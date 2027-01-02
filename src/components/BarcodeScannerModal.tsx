import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, Keyboard, RefreshCw, ScanLine, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  title?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  title = 'Scan Barcode or QR Label',
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const activeRef = useRef<boolean>(false);

  const [manualCode, setManualCode] = useState('');
  const [cameraState, setCameraState] = useState<'idle' | 'requesting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraErrorKind, setCameraErrorKind] = useState<'permission' | 'unavailable' | 'other' | null>(null);
  const [supportsDetector, setSupportsDetector] = useState(false);

  const onDetectedRef = useRef(onDetected);
  const onCloseRef = useRef(onClose);
  onDetectedRef.current = onDetected;
  onCloseRef.current = onClose;

  const stopCamera = useCallback(() => {
    activeRef.current = false;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState((prev) => (prev === 'active' || prev === 'requesting' ? 'idle' : prev));
  }, []);

  const startCameraScan = useCallback(async () => {
    stopCamera();
    activeRef.current = true;
    setCameraError(null);
    setCameraErrorKind(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraErrorKind('unavailable');
      setCameraError(
        'Camera access is unavailable in this browser or context (requires HTTPS). Use a USB scanner or enter the code below.',
      );
      return;
    }

    setCameraState('requesting');

    const hasDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    setSupportsDetector(hasDetector);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch (primaryErr) {
      const errName = primaryErr instanceof Error ? primaryErr.name : '';
      if (errName === 'OverconstrainedError' || errName === 'NotFoundError') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } catch (fallbackErr) {
          if (!activeRef.current) return;
          handleCameraError(fallbackErr);
          return;
        }
      } else {
        if (!activeRef.current) return;
        handleCameraError(primaryErr);
        return;
      }
    }

    if (!activeRef.current) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    streamRef.current = stream;
    setCameraState('active');

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.srcObject = stream;
      await videoEl.play().catch(() => {});
    }

    if (hasDetector && window.BarcodeDetector) {
      const detector = new window.BarcodeDetector({
        formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'upc_a'],
      });

      const scanFrame = async () => {
        if (!activeRef.current) return;
        const currentVideo = videoRef.current;
        if (currentVideo && currentVideo.readyState >= 2) {
          try {
            const hits = await detector.detect(currentVideo);
            const firstValue = hits.find((h) => h.rawValue && h.rawValue.trim())?.rawValue?.trim();
            if (firstValue && activeRef.current) {
              stopCamera();
              onDetectedRef.current(firstValue);
              onCloseRef.current();
              return;
            }
          } catch {
            // Keep scanning on the next animation frame
          }
        }
        rafRef.current = window.requestAnimationFrame(() => {
          void scanFrame();
        });
      };

      rafRef.current = window.requestAnimationFrame(() => {
        void scanFrame();
      });
    }

    function handleCameraError(err: unknown) {
      const name = err instanceof Error ? err.name : '';
      const message = err instanceof Error ? err.message : '';
      setCameraState('error');

      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission/i.test(message)) {
        setCameraErrorKind('permission');
        setCameraError(
          'Camera permission was denied or blocked. Tap "Enable Camera" to prompt again, or allow camera access in your browser site settings.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraErrorKind('unavailable');
        setCameraError('No camera was detected on this device. Use a USB scanner or type the code below.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setCameraErrorKind('other');
        setCameraError('Your camera is currently in use by another app. Close it and tap "Retry Camera".');
      } else {
        setCameraErrorKind('other');
        setCameraError(
          message
            ? `Unable to start camera (${message}). Tap "Retry Camera" or enter the code below.`
            : 'Unable to start camera. Tap "Retry Camera" or enter the code below.',
        );
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCameraError(null);
      setCameraErrorKind(null);
      setCameraState('idle');
      return;
    }

    setManualCode('');
    void startCameraScan();

    return () => {
      stopCamera();
    };
  }, [isOpen, startCameraScan, stopCamera]);

  // Ensure the stream attaches cleanly if the video element mounts after state changes
  useEffect(() => {
    if (cameraState === 'active' && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [cameraState]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    stopCamera();
    onDetected(cleaned);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-surface-1 border border-line rounded-lg max-w-lg w-full overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ScanLine className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <h2 className="text-base font-display font-semibold text-text">{title}</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-text-muted hover:text-text rounded-md hover:bg-surface-2 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Camera Preview (video element stays mounted so stream always attaches cleanly) */}
          <div className="relative aspect-video rounded-md overflow-hidden bg-surface-0 border border-line flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              className={cameraState === 'active' ? 'w-full h-full object-cover' : 'hidden'}
            />

            {cameraState === 'active' && (
              <>
                <div className="pointer-events-none absolute inset-6 border-2 border-brand-400/70 rounded-md" />
                <div className="absolute bottom-2 inset-x-3 px-2.5 py-1 rounded bg-black/70 text-white text-xs flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-brand-400 shrink-0" />
                    <span>
                      {supportsDetector
                        ? 'Point camera at QR / Code128 bin label'
                        : 'Live camera active — type or use USB scanner below'}
                    </span>
                  </span>
                </div>
              </>
            )}

            {cameraState !== 'active' && (
              <div className="p-4 text-center space-y-3">
                <Camera className="w-7 h-7 text-text-muted mx-auto" />
                <p className="text-xs text-text-muted max-w-sm leading-relaxed">
                  {cameraState === 'requesting'
                    ? 'Requesting camera permission… Tap Allow when your device prompts you.'
                    : cameraError || 'Ready to scan using your device camera.'}
                </p>
                {cameraState !== 'requesting' && cameraErrorKind !== 'unavailable' && (
                  <button
                    type="button"
                    onClick={() => void startCameraScan()}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{cameraErrorKind === 'permission' ? 'Enable Camera' : 'Retry Camera'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* USB Keyboard Wedge / Manual Entry */}
          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label
              htmlFor="barcode-manual-entry"
              className="text-xs font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5"
            >
              <Keyboard className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              USB Scanner / Manual Code Entry
            </label>
            <div className="flex gap-2">
              <input
                id="barcode-manual-entry"
                ref={manualInputRef}
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Scan with gun or type Item / OEM code..."
                className="flex-1 min-h-[44px] px-3 py-2 bg-surface-0 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-500"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                Lookup
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
