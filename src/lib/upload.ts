export type UploadKind = "text" | "pdf" | "audio" | "video";

export function detectUploadKind(file: File): UploadKind | null {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|oga|aac|flac|webm)$/.test(name)) {
    return "audio";
  }
  if (file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|avi|m4v)$/.test(name)) {
    return "video";
  }
  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    return "pdf";
  }
  if (file.type.startsWith("text/") || /\.(txt|md|csv)$/.test(name)) {
    return "text";
  }
  return null;
}

export function normalizeMime(file: File, kind: UploadKind): string {
  const mime = file.type || "";
  if (kind === "pdf") return "application/pdf";
  if (kind === "audio") {
    if (mime === "audio/x-m4a" || mime === "audio/m4a" || /\.m4a$/.test(file.name.toLowerCase())) {
      return "audio/mp4";
    }
    if (mime.startsWith("audio/")) return mime;
    return "audio/mpeg";
  }
  if (kind === "video") {
    if (mime.startsWith("video/")) return mime;
    return "video/mp4";
  }
  return "text/plain";
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(file);
  });
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
