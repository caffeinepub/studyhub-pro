/**
 * StorageClient uploads files directly to the ICP backend canister
 * using chunked uploads, bypassing any external blob gateway.
 *
 * The actor is injected via setActor() after it becomes available.
 */

import type { backendInterface } from "../backend.d";

const CHUNK_SIZE = 512 * 1024; // 512 KB

export class StorageClient {
  private actor: backendInterface | null = null;

  setActor(actor: backendInterface) {
    this.actor = actor;
  }

  /**
   * Upload bytes directly to the canister in chunks.
   */
  async putFile(
    bytes: Uint8Array,
    onProgress?: (pct: number) => void,
  ): Promise<{ hash: string }> {
    if (!this.actor) throw new Error("Actor not available for upload");
    return this._uploadToCanister(bytes, onProgress);
  }

  private async _uploadToCanister(
    bytes: Uint8Array,
    onProgress?: (pct: number) => void,
  ): Promise<{ hash: string }> {
    const actor = this.actor!;
    const fileId = `file_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const totalChunks = Math.ceil(bytes.length / CHUNK_SIZE);

    for (let i = 0; i < totalChunks; i++) {
      const chunk = bytes.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      await actor.uploadFileChunk(fileId, BigInt(i), chunk);
      if (onProgress) onProgress(Math.round(((i + 1) / totalChunks) * 90));
    }

    await actor.finalizeFile(
      fileId,
      fileId,
      "application/octet-stream",
      BigInt(totalChunks),
      BigInt(bytes.length),
    );

    if (onProgress) onProgress(100);
    return { hash: fileId };
  }

  /**
   * Get a blob URL for a canister-stored file.
   * The hash IS the fileId; we reconstruct the blob from chunks.
   */
  async getDirectURL(hash: string): Promise<string> {
    if (!this.actor) throw new Error("Actor not available for download");
    return this._downloadFromCanister(hash);
  }

  private async _downloadFromCanister(fileId: string): Promise<string> {
    const actor = this.actor!;
    const meta = await actor.getFileMeta(fileId);
    if (!meta) throw new Error(`File not found: ${fileId}`);

    const totalChunks = Number(meta.totalChunks);
    const chunks: Uint8Array[] = [];

    for (let i = 0; i < totalChunks; i++) {
      const chunk = await actor.getFileChunk(fileId, BigInt(i));
      if (!chunk) throw new Error(`Missing chunk ${i} for ${fileId}`);
      chunks.push(new Uint8Array(chunk));
    }

    const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const mimeType = meta.fileType || "application/octet-stream";
    const blob = new Blob([merged], { type: mimeType });
    return URL.createObjectURL(blob);
  }
}
