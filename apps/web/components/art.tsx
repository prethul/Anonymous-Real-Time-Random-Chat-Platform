import Image from "next/image";

export function Art({ en }: { en: boolean }) {
  return (
    <div
      className="campus-scene"
      role="img"
      aria-label={
        en
          ? "Two students at Uttara University"
          : "উত্তরা বিশ্ববিদ্যালয়ের দুই শিক্ষার্থী"
      }
    >
      <Image
        className="campus-photo"
        src="/campus/uttara.webp"
        width={1536}
        height={1024}
        preload
        unoptimized
        alt=""
      />
      {(["left", "right"] as const).map((side) => (
        <Image
          key={side}
          className={"student student-" + side}
          src={"/campus/student-" + side + ".webp"}
          width={side === "left" ? 700 : 616}
          height={1024}
          loading="eager"
          unoptimized
          alt=""
        />
      ))}
      <svg
        className="campus-waves"
        viewBox="0 0 1440 150"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id="wave">
            <stop stopColor="#667afc" />
            <stop offset=".38" stopColor="#adbcff" />
            <stop offset="1" stopColor="#2878ff" />
          </linearGradient>
        </defs>
        <path
          fill="url(#wave)"
          opacity=".88"
          d="M0 0C240 65 216 139 718 141S1200 66 1440 6V150H0Z"
        />
        <path
          fill="currentColor"
          opacity=".4"
          d="M0 78C200 50 320 146 718 145S1260 60 1440 52V150H0Z"
        />
      </svg>
    </div>
  );
}
