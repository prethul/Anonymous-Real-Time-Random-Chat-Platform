import {createHmac,randomBytes,randomInt,createHash} from "node:crypto"
import {Prisma,WallUser} from "@prisma/client"
import {Server,Socket} from "socket.io"
import {ClientEvents,ServerEvents,WallEvents,z} from "@ochena/shared"
import {db,env} from "./config"
import {socialSchema,social,notify,block,Notify} from "./wall-social"
import {Limits,moderate} from "./safety"

const id=z.uuid(), category=z.string().trim().min(1).max(48)
const page={cursor:z.object({score:z.number().finite(),id}).optional()}
const schema=z.discriminatedUnion("op",[
 z.strictObject({op:z.literal("open"),token:z.string().regex(/^[a-f0-9]{64}$/).optional()}),
 z.strictObject({op:z.literal("feed"),mode:z.enum(["Latest","Trending","My Posts"]),category:category.optional(),post:id.optional(),thread:id.optional(),...page}),
 z.strictObject({op:z.literal("write"),id:id.optional(),post:id.optional(),reply:id.optional(),category:category.optional(),body:z.string()}),
 z.strictObject({op:z.literal("react"),id,kind:z.enum(["Like","Love","Funny","Sad","Support"]).nullable()}),
 z.strictObject({op:z.enum(["delete","block"]),id}),
 z.strictObject({op:z.literal("report"),id,reason:z.enum(["Threat","Harassment","Exploitation","Personal information","Spam","Other harm"])}),
])
export class WallError extends Error {}
export function fail(message="This item is unavailable."):never{throw new WallError(message)}
export function clean(input:string,max:number){
 const body=input.trim().normalize("NFC")
 if(!body || [...body].length>max || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(body.replace(/[\n\r\t]/g,""))) fail("Check your text and character count.")
 if(moderate(body)||/kill (yourself|you)|send nudes|child porn|মেরে ফেল|আত্মহত্যা কর/iu.test(body)) fail("Please remove harmful words, links or personal information.")
 return body
}
const pick=(items:string[])=>items[randomInt(items.length)]
const publicUser={name:true,avatar:true}
const live={deleted:false,removed:false}
export function visible(me:string):Prisma.WallEntryWhereInput{
 return {...live,user:{blocks:{none:{other:me}},blocked:{none:{author:me}}}}
}
type Command=z.infer<typeof schema>
async function feed(me:string,q:Extract<Command,{op:"feed"}>){
 const allowed=visible(me)
 if(q.thread && !await db.wallEntry.findFirst({where:{...allowed,id:q.thread,post:null}}))fail()
 const trend=q.mode==="Trending"&&!q.thread
 // Log of (1 + engagement) with a 24h exponential decay. The shared
 // current-time offset cancels out, keeping cursor scores stable across pages.
 const score=trend?Prisma.sql`EXTRACT(EPOCH FROM e.created)::float8/86400 + LN(1::float8 +
 (SELECT count(*) FROM "WallReaction" r WHERE r.entry=e.id) +
 2*(SELECT count(*) FROM "WallEntry" c WHERE c.post=e.id AND NOT c.removed AND NOT c.deleted))`:Prisma.sql`EXTRACT(EPOCH FROM e.created)::float8`
 const rows=await db.$queryRaw<{id:string,score:number}[]>`
 SELECT * FROM (SELECT e.id, ${score} score FROM "WallEntry" e
 WHERE NOT e.removed AND NOT e.deleted AND
 ${q.thread?Prisma.sql`e.post=${q.thread}`:Prisma.sql`e.post IS NULL`}
 ${q.post?Prisma.sql`AND e.id=${q.post}`:Prisma.empty}
 ${q.mode==="My Posts"?Prisma.sql`AND e.author=${me}`:Prisma.empty}
 ${q.category?Prisma.sql`AND e.category=${q.category}`:Prisma.empty}
 AND NOT EXISTS (SELECT 1 FROM "WallBlock" b WHERE (b.author=${me} AND b.other=e.author) OR (b.other=${me} AND b.author=e.author))
 ) ranked ${q.cursor?Prisma.sql`WHERE (score,id)<(${q.cursor.score}::float8,${q.cursor.id})`:Prisma.empty}
 ORDER BY score DESC,id DESC LIMIT 13`
 const entries=await db.wallEntry.findMany({where:{...allowed,id:{in:rows.slice(0,12).map(r=>r.id)}}, include:{
 user:{select:{...publicUser,incoming:true,suspended:true}},
 reactions:{where:{author:me},select:{kind:true}},
 _count:{select:{reactions:true,comments:{where:allowed}}},
 parent:{select:{author:true,body:true,deleted:true,removed:true,user:{select:publicUser}}}
 }})
 const parents=q.thread?await db.wallEntry.findMany({where:{...allowed,id:{in:entries.flatMap(e=>e.reply?[e.reply]:[])}},select:{id:true}}):[]
 return {cursor:rows.length>12?rows[11]:null,items:entries.sort((a,b)=>rows.findIndex(r=>r.id===a.id)-rows.findIndex(r=>r.id===b.id)).map(e=>({
 id:e.id,name:e.user.name,avatar:e.user.avatar,incoming:e.user.incoming&&!e.user.suspended,mine:e.author===me,body:e.body,category:e.category,created:e.created,post:e.post,reply:e.reply,
 quote:e.parent&&parents.some(p=>p.id===e.reply)?e.parent.user.name+" · "+e.parent.body.slice(0,80):null,
 reactions:e._count.reactions,comments:e._count.comments,kind:e.reactions[0]?.kind
 }))}
}
export function quota(limits:Limits,me:string,ip:string,key:string,max:number,ms=60000){
 if(!limits.take("wall:"+key+me,max,ms)||!limits.take("wallip:"+key+ip,max*5,ms))fail("Too many attempts. Please wait.")
}
async function execute(me:WallUser,q:Exclude<Command,{op:"open"}>,limits:Limits,ip:string,emit:Notify){
 const author=me.id,allowed=visible(author)
 if(q.op==="feed")return feed(author,q)
 quota(limits,author,ip,q.op,q.op==="write"?8:q.op==="report"?5:40,q.op==="report"?3600000:60000)
 const alerts=new Set<string>()
 await db.$transaction(async tx=>{
 const target=q.id?await tx.wallEntry.findFirst({where:{id:q.id,...allowed}}):null
 if(q.id&&!target)fail()
 const post=target?.post??(q.op==="write"?q.post:undefined)
 if(post&&!await tx.wallEntry.findFirst({where:{id:post,post:null,...allowed}}))fail()
 if(q.op==="write"){
 if(target&&(target.author!==author||q.post||q.reply))fail()
 if(post?!!q.category:(!q.category||q.reply||!await tx.wallCategory.findFirst({where:{name:q.category,enabled:true}})))fail("Choose an active category.")
 if(q.reply&&(!post||!await tx.wallEntry.findFirst({where:{...allowed,post,id:q.reply,reply:null}})))fail()
 const body=clean(q.body,post?env.WALL_COMMENT_LIMIT:env.WALL_POST_LIMIT)
 const fingerprint=createHash("sha256").update(body.normalize("NFKC").toLowerCase().replace(/[\s\u200b-\u200f]/g,"")).digest("hex")
 if(await tx.wallEntry.findFirst({where:{author,fingerprint,id:{not:q.id},created:{gt:new Date(Date.now()-600000)}}}))fail("You already shared that recently.")
 const data={body,fingerprint,category:q.category}
 if(target)await tx.wallEntry.update({where:{id:target.id,author,...live},data})
 else {
 await tx.wallEntry.create({data:{...data,author,post,reply:q.reply}})
 if(post){
 for(const key of [q.reply,post]){
 if(!key)continue
 const {author:owner}=await tx.wallEntry.findUniqueOrThrow({where:{id:key}})
 if(owner===author||alerts.has(owner))continue
 await notify(tx,owner,me.name+(key===post?" commented on your post.":" replied to your comment."),post)
 alerts.add(owner)
 }
 }
 }
 return
 }
 if(!target)fail()
 const entry=target.id,other=target.author
 if(q.op==="delete"){
 if(other!==author)fail()
 await tx.wallEntry.update({where:{id:entry,author},data:{deleted:true,body:"",fingerprint:""}})
 }else if(q.op==="react"){
 if(!q.kind)await tx.wallReaction.deleteMany({where:{entry,author}})
 else {
 const where={entry_author:{entry,author}}
 const previous=await tx.wallReaction.findUnique({where})
 await tx.wallReaction.upsert({where,create:{entry,author,kind:q.kind},update:{kind:q.kind}})
 if(!previous&&other!==author&&!post){
 await notify(tx,other,me.name+" reacted to your post · "+q.kind,entry)
 alerts.add(other)
 }
 }
 }else{
 if(other===author)fail()
 if(q.op==="block"){await block(tx,author,other);alerts.add(other);alerts.add(author)}
 else if(q.op==="report")await tx.wallReport.create({data:{author,entry,reason:q.reason,evidence:target.body}})
 }
 },{isolationLevel:"Serializable"})
 for(const owner of alerts){emit(owner);if(q.op==="block")emit(owner,"room")}
}
export type WallIO=Server<ClientEvents,ServerEvents>
export function attachWall(io:WallIO,base:Socket<ClientEvents,ServerEvents>,limits:Limits,ready:()=>boolean){
 const socket=base as Socket<ClientEvents&WallEvents,ServerEvents>
 let owner:string|undefined,busy=false
 socket.on("wall",async(payload,ack)=>{
 if(typeof ack!=="function")return
 try{
 if(!ready())fail("Reconnect to the server.")
 const q=z.union([schema,socialSchema]).parse(payload),ip=socket.data.ip
 if(q.op==="leave"){if(owner)socket.leave("guest:"+owner);socket.leave("wall");owner=undefined;ack({data:true});return}
 if(q.op==="open"){
 if(busy)fail("Already connecting.")
 busy=true
 try{
 const token=q.token??randomBytes(32).toString("hex")
 const hash=createHmac("sha256",env.SESSION_SECRET).update("wall:"+token).digest("hex")
 if(!q.token&&!limits.take("wall-create"+ip,10))fail("Please wait before creating another identity.")
 const user=q.token?await db.wallUser.findUnique({where:{hash}}):await db.wallUser.create({data:{hash,name:pick(["Silent","Mystery","Unknown","Midnight","Quiet","Silver"])+" "+pick(["Moon","Fox","Soul","Star","River","Cloud"])+" #"+randomInt(100,1000),avatar:pick(["🦊","🐼","🐳","🐝","🦉","🐢","🐈","🦋"])}})
 if(!user||user.suspended)fail("Wall access unavailable for this identity.")
 if(owner)socket.leave("guest:"+owner)
 owner=user.id
 socket.join("guest:"+owner)
 socket.join("wall")
 const categories=await db.wallCategory.findMany({where:{enabled:true},orderBy:{name:"asc"}})
 ack({data:{token,name:user.name,avatar:user.avatar,incoming:user.incoming,categories,postLimit:env.WALL_POST_LIMIT,commentLimit:env.WALL_COMMENT_LIMIT}})
 }finally{busy=false}
 return
 }
 if(!owner)fail()
 const user=await db.wallUser.findUnique({where:{id:owner}})
 if(!user||user.suspended)fail("Wall access suspended.")
 if(Date.now()-Number(user.seen)>300000)await db.wallUser.update({where:{id:owner},data:{seen:new Date()}})
 const emit:Notify=(id,area="inbox")=>io.to("guest:"+id).emit("wall:update",area)
 const socialOp=socialSchema.safeParse(q)
 if(socialOp.success)ack({data:await social(user,socialOp.data,limits,ip,emit)??true})
 else {
 const core=schema.parse(q)
 if(core.op==="open")fail()
 ack({data:await execute(user,core,limits,ip,emit)??true})
 if(!["feed","report"].includes(core.op))socket.to("wall").emit("wall:update","feed")
 }
 }catch(e){
 ack({error:e instanceof WallError?e.message:e instanceof z.ZodError?"Invalid request.":e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002"?"Already submitted.":"Could not complete this request. Please retry."})
 }
 })
}