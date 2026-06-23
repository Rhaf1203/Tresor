// Content sniffing for uploads — the extension allowlist alone trusts the
// filename, and a renamed executable must not land in the vault as a "pdf".

/** Validation failures carry a user-facing message, unlike unexpected errors. */
export class FileValidationError extends Error {}

const ZIP = [[0x50, 0x4b, 0x03, 0x04], [0x50, 0x4b, 0x05, 0x06], [0x50, 0x4b, 0x07, 0x08]];
const OLE = [[0xd0, 0xcf, 0x11, 0xe0]];

const SIGNATURES: Record<string, number[][]> = {
  pdf:  [[0x25, 0x50, 0x44, 0x46]], // %PDF
  png:  [[0x89, 0x50, 0x4e, 0x47]],
  jpg:  [[0xff, 0xd8, 0xff]],
  jpeg: [[0xff, 0xd8, 0xff]],
  docx: ZIP,
  xlsx: ZIP,
  doc:  OLE,
  xls:  OLE,
  // txt has no signature — any content is a valid text file
};

export function matchesFileType(bytes: Uint8Array, ext: string): boolean {
  const signatures = SIGNATURES[ext.toLowerCase()];
  if (!signatures) return true;
  return signatures.some(sig =>
    sig.length <= bytes.length && sig.every((b, i) => bytes[i] === b),
  );
}

/** Throws a plain-language FileValidationError when content and extension disagree. */
export function assertFileContentMatches(bytes: Uint8Array, name: string, ext: string): void {
  if (!matchesFileType(bytes, ext)) {
    throw new FileValidationError(
      `"${name}" doesn't look like a real .${ext} file — its content doesn't match the file type.`,
    );
  }
}
