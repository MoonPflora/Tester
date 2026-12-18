export function computeAvatarInitials(name: string, fallback = "U"): string {
  const cleanName = name.trim();
  if (!cleanName) return fallback;
  return (
    cleanName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || fallback
  );
}

export function formatSecondsClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} چرکە`;
  if (secs === 0) return `${mins} خولەک`;
  return `${mins}خ ${secs}چ`;
}

export function getOptionLetter(index: number): string {
  return ["ئـ", "ب", "ج", "د"][index] || String(index + 1);
}

export function extractRoomCodeFromInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  try {
    if (
      trimmed.includes("http://") ||
      trimmed.includes("https://") ||
      trimmed.includes("?room=")
    ) {
      const url = new URL(
        trimmed.startsWith("http")
          ? trimmed
          : `https://example.com/${trimmed.replace(/^\//, "")}`
      );
      const param = url.searchParams.get("room");
      if (param) {
        return param.trim().toUpperCase();
      }
    }
  } catch {
    // fall through to raw string normalization
  }
  return trimmed
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "-")
    .replace(/-+/g, "-");
}

export function buildRoomInviteLink(roomId: string): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("room", roomId);
  return url.toString();
}
