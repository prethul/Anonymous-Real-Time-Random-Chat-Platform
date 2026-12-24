import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { brand } from "../lib/copy";

export const alt = brand.name + " — " + brand.tagline[1];
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Preview() {
  const scene = await readFile(join(process.cwd(), "public/rooftop/day.png"));
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        width: "100%",
        height: "100%",
        background: "#fffaf6",
        color: "#201b32",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          paddingLeft: 52,
          width: 530,
        }}
      >
        <div style={{ fontSize: 48, color: "#773cef", marginBottom: 42 }}>
          {brand.name}
        </div>
        <div style={{ fontSize: 64 }}>{brand.title[1][0]}</div>
        <div style={{ fontSize: 64, color: "#773cef" }}>
          {brand.title[1][1]}
        </div>
      </div>
      <img
        src={"data:image/png;base64," + scene.toString("base64")}
        width={670}
        height={470}
        style={{ objectFit: "contain" }}
        alt=""
      />
    </div>,
    size,
  );
}
