import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Alibi: the murder mystery that makes networking easy";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const font = await readFile(join(process.cwd(), "src/app/fonts/SpecialElite-Regular.ttf"));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "radial-gradient(ellipse at 50% 0%, #3a1212 0%, #0B0B0B 65%)",
          color: "#F1EFE8",
          fontFamily: "Special Elite",
          position: "relative",
        }}
      >
        {/* police tape */}
        <div
          style={{
            position: "absolute",
            bottom: 70,
            left: -40,
            width: 1300,
            height: 54,
            background: "#E24B4A",
            transform: "rotate(-4deg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#0B0B0B",
            fontSize: 26,
            letterSpacing: 6,
            whiteSpace: "nowrap",
            overflow: "hidden",
          }}
        >
          CRIME SCENE · DO NOT CROSS · EVERYONE&apos;S A SUSPECT · DO NOT CROSS
        </div>

        <div
          style={{
            display: "flex",
            border: "3px solid #E24B4A",
            background: "#791F1F",
            borderRadius: 999,
            padding: "10px 32px",
            fontSize: 30,
            letterSpacing: 6,
          }}
        >
          INCIDENT REPORTED
        </div>
        <div style={{ display: "flex", fontSize: 200, letterSpacing: 40, marginTop: 24 }}>
          ALIB<span style={{ color: "#E24B4A" }}>I</span>
        </div>
        <div style={{ display: "flex", fontSize: 40, color: "#F1EFE8", marginTop: -10 }}>
          The murder mystery that makes networking easy.
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#888780", marginTop: 16 }}>
          The killer is still in this room.
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: "Special Elite", data: font, style: "normal", weight: 400 }],
    },
  );
}
