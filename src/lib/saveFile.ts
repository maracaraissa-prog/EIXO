/**
 * Entrega um arquivo gerado pelo app à usuária.
 * - Celular (com suporte): abre a folha de compartilhamento do sistema,
 *   que permite "Salvar em Arquivos", enviar ao Drive, e-mail etc.
 * - Computador: baixa o arquivo para a pasta de Downloads.
 * Nada é enviado a servidores pelo EIXO.
 */
export type SaveOutcome = 'downloaded' | 'shared' | 'cancelled';

const isTouchDevice = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

export async function saveFile(blob: Blob, filename: string): Promise<SaveOutcome> {
  if (isTouchDevice() && typeof navigator.canShare === 'function') {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: filename });
        return 'shared';
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return 'cancelled';
        // Se o compartilhamento falhar, cai para o download comum.
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}
