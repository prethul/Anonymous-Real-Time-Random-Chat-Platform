-- CreateTable
CREATE TABLE "WallUser" (
    "id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "avatar" TEXT NOT NULL,
    "incoming" BOOLEAN NOT NULL DEFAULT true,
    "suspended" BOOLEAN NOT NULL DEFAULT false,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WallUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WallCategory" (
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "WallCategory_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "WallEntry" (
    "id" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "category" TEXT,
    "post" TEXT,
    "reply" TEXT,
    "body" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "removed" BOOLEAN NOT NULL DEFAULT false,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WallEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WallReaction" (
    "entry" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WallReaction_pkey" PRIMARY KEY ("entry","author")
);

-- CreateTable
CREATE TABLE "WallBlock" (
    "author" TEXT NOT NULL,
    "other" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WallBlock_pkey" PRIMARY KEY ("author","other")
);

-- CreateTable
CREATE TABLE "WallReport" (
    "id" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "entry" TEXT,
    "room" TEXT,
    "reason" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WallReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WallAction" (
    "id" TEXT NOT NULL,
    "admin" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "report" TEXT,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WallAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WallNotice" (
    "id" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "post" TEXT,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WallNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WallRoom" (
    "id" TEXT NOT NULL,
    "pair" TEXT,
    "sender" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "post" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "expires" TIMESTAMP(3) NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WallRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WallMessage" (
    "id" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WallMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WallUser_hash_key" ON "WallUser"("hash");

-- CreateIndex
CREATE INDEX "WallUser_seen_idx" ON "WallUser"("seen");

-- CreateIndex
CREATE INDEX "WallEntry_post_created_id_idx" ON "WallEntry"("post", "created", "id");

-- CreateIndex
CREATE INDEX "WallEntry_category_created_id_idx" ON "WallEntry"("category", "created", "id");

-- CreateIndex
CREATE INDEX "WallEntry_author_created_id_idx" ON "WallEntry"("author", "created", "id");

-- CreateIndex
CREATE INDEX "WallEntry_author_fingerprint_created_idx" ON "WallEntry"("author", "fingerprint", "created");

-- CreateIndex
CREATE INDEX "WallEntry_reply_idx" ON "WallEntry"("reply");

-- CreateIndex
CREATE INDEX "WallBlock_other_idx" ON "WallBlock"("other");

-- CreateIndex
CREATE INDEX "WallReport_resolved_created_idx" ON "WallReport"("resolved", "created");

-- CreateIndex
CREATE UNIQUE INDEX "WallReport_author_entry_key" ON "WallReport"("author", "entry");

-- CreateIndex
CREATE UNIQUE INDEX "WallReport_author_room_key" ON "WallReport"("author", "room");

-- CreateIndex
CREATE INDEX "WallAction_created_idx" ON "WallAction"("created");

-- CreateIndex
CREATE INDEX "WallNotice_owner_created_idx" ON "WallNotice"("owner", "created");

-- CreateIndex
CREATE INDEX "WallNotice_owner_read_idx" ON "WallNotice"("owner", "read");

-- CreateIndex
CREATE UNIQUE INDEX "WallRoom_pair_key" ON "WallRoom"("pair");

-- CreateIndex
CREATE INDEX "WallRoom_sender_state_idx" ON "WallRoom"("sender", "state");

-- CreateIndex
CREATE INDEX "WallRoom_recipient_state_idx" ON "WallRoom"("recipient", "state");

-- CreateIndex
CREATE INDEX "WallRoom_expires_idx" ON "WallRoom"("expires");

-- CreateIndex
CREATE INDEX "WallMessage_room_created_idx" ON "WallMessage"("room", "created");

-- AddForeignKey
ALTER TABLE "WallEntry" ADD CONSTRAINT "WallEntry_author_fkey" FOREIGN KEY ("author") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallEntry" ADD CONSTRAINT "WallEntry_category_fkey" FOREIGN KEY ("category") REFERENCES "WallCategory"("name") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallEntry" ADD CONSTRAINT "WallEntry_post_fkey" FOREIGN KEY ("post") REFERENCES "WallEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallEntry" ADD CONSTRAINT "WallEntry_reply_fkey" FOREIGN KEY ("reply") REFERENCES "WallEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallReaction" ADD CONSTRAINT "WallReaction_entry_fkey" FOREIGN KEY ("entry") REFERENCES "WallEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallReaction" ADD CONSTRAINT "WallReaction_author_fkey" FOREIGN KEY ("author") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallBlock" ADD CONSTRAINT "WallBlock_author_fkey" FOREIGN KEY ("author") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallBlock" ADD CONSTRAINT "WallBlock_other_fkey" FOREIGN KEY ("other") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallReport" ADD CONSTRAINT "WallReport_author_fkey" FOREIGN KEY ("author") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallReport" ADD CONSTRAINT "WallReport_entry_fkey" FOREIGN KEY ("entry") REFERENCES "WallEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallReport" ADD CONSTRAINT "WallReport_room_fkey" FOREIGN KEY ("room") REFERENCES "WallRoom"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallAction" ADD CONSTRAINT "WallAction_report_fkey" FOREIGN KEY ("report") REFERENCES "WallReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallNotice" ADD CONSTRAINT "WallNotice_owner_fkey" FOREIGN KEY ("owner") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallRoom" ADD CONSTRAINT "WallRoom_sender_fkey" FOREIGN KEY ("sender") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallRoom" ADD CONSTRAINT "WallRoom_recipient_fkey" FOREIGN KEY ("recipient") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallRoom" ADD CONSTRAINT "WallRoom_post_fkey" FOREIGN KEY ("post") REFERENCES "WallEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallMessage" ADD CONSTRAINT "WallMessage_room_fkey" FOREIGN KEY ("room") REFERENCES "WallRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WallMessage" ADD CONSTRAINT "WallMessage_author_fkey" FOREIGN KEY ("author") REFERENCES "WallUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WallEntry" ADD CHECK ((post IS NULL AND category IS NOT NULL AND reply IS NULL) OR (post IS NOT NULL AND category IS NULL));
ALTER TABLE "WallReport" ADD CHECK (num_nonnulls(entry,room)=1);
ALTER TABLE "WallRoom" ADD CHECK (sender <> recipient AND state IN ('pending','active','closed'));
INSERT INTO "WallCategory" (name,icon) VALUES
('Confessions','🌙'),('Relationships','💞'),('University Life','🎓'),('Random Thoughts','💭'),('Funny & Memes','😂'),('Life Advice','🌱'),('Mental Wellness','🪷'),('Ask Anything','💡'),('Story Sharing','📖'),('General Discussion','☕');
DO $$
DECLARE t text; r text;
BEGIN
 FOREACH t IN ARRAY ARRAY['WallUser','WallEntry','WallCategory','WallReport','WallReaction','WallBlock','WallRoom','WallNotice','WallMessage','WallAction'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC',t);
   FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
     IF EXISTS (SELECT FROM pg_roles WHERE rolname=r) THEN
       EXECUTE format('REVOKE ALL ON TABLE %I FROM %I',t,r);
     END IF;
   END LOOP;
 END LOOP;
END $$;
