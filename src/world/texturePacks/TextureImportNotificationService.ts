/**
 * STORM CORE ENGINE — TEXTURE IMPORT NOTIFICATION SERVICE
 * 
 * Gerencia a sequência de notificações visuais pop-up (toasts discretos)
 * durante o ciclo de vida da importação e tradução de texturas.
 */

export interface TextureToastNotification {
  id: string;
  title: string;
  subtitle: string;
  type: 'start' | 'translation' | 'complete' | 'info';
  durationMs: number;
}

type NotificationListener = (toast: TextureToastNotification | null) => void;

export class TextureImportNotificationService {
  private static listeners = new Set<NotificationListener>();
  private static currentToast: TextureToastNotification | null = null;
  private static activeTimeout: any = null;

  public static subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    listener(this.currentToast);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private static notify(toast: TextureToastNotification | null): void {
    this.currentToast = toast;
    for (const listener of this.listeners) {
      listener(toast);
    }
  }

  /**
   * Executa a sequência oficial de 3 notificações de ~3 segundos cada:
   * 1. Importação iniciada (<nome do pacote>)
   * 2. Tradução iniciada (Minecraft)
   * 3. Importação completa (<nome do pacote>)
   */
  public static async triggerImportSequence(packName: string): Promise<void> {
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

    // Passo 1: Importação iniciada
    this.showToast({
      id: `toast_1_${Date.now()}`,
      title: 'Importação iniciada',
      subtitle: packName,
      type: 'start',
      durationMs: 3000,
    });
    await sleep(3200);

    // Passo 2: Tradução iniciada
    this.showToast({
      id: `toast_2_${Date.now()}`,
      title: 'Tradução iniciada',
      subtitle: 'Minecraft',
      type: 'translation',
      durationMs: 3000,
    });
    await sleep(3200);

    // Passo 3: Importação completa
    this.showToast({
      id: `toast_3_${Date.now()}`,
      title: 'Importação completa',
      subtitle: packName,
      type: 'complete',
      durationMs: 3000,
    });
    await sleep(3200);

    this.dismiss();
  }

  public static showToast(toast: TextureToastNotification): void {
    if (this.activeTimeout) {
      clearTimeout(this.activeTimeout);
      this.activeTimeout = null;
    }

    this.notify(toast);

    this.activeTimeout = setTimeout(() => {
      this.dismiss();
    }, toast.durationMs);
  }

  public static dismiss(): void {
    if (this.activeTimeout) {
      clearTimeout(this.activeTimeout);
      this.activeTimeout = null;
    }
    this.notify(null);
  }
}
