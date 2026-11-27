import type { readLocalFile } from '@evidenceworks/document/local-file'

export interface MarkletDesktop {
  readSource(file: File): Promise<Awaited<ReturnType<typeof readLocalFile>> | undefined>
}

declare global { interface Window { markletDesktop?: MarkletDesktop } }
