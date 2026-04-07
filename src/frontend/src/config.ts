import { StorageClient } from "./utils/StorageClient";

let storageClientInstance: StorageClient | null = null;

export async function getStorageClient(): Promise<StorageClient> {
  if (storageClientInstance) return storageClientInstance;
  storageClientInstance = new StorageClient();
  return storageClientInstance;
}
