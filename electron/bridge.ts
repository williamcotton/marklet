import type { readLocalFile } from '@evidenceworks/document/local-file'

export interface MarkletDesktop {
  readSource(file: File): Promise<Awaited<ReturnType<typeof readLocalFile>> | undefined>
  onOpen(listener: (file: { name: string; bytes: Uint8Array<ArrayBuffer> }) => void): () => void
}

declare global { interface Window { markletDesktop?: MarkletDesktop } }
