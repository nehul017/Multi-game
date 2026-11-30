'use client';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  if (!open) return null;
  return (
    <div className="bex-overlay" role="dialog" aria-labelledby="bex-how-title">
      <div className="bex-overlay-card">
        <h2 id="bex-how-title">How to Play</h2>
        <ul className="bex-how-list">
          <li>Slide blocks along their axis — horizontal blocks move left/right; vertical blocks move up/down.</li>
          <li>Blocks cannot overlap. Only the red block may leave the board, and only through the exit on its row.</li>
          <li>Slide the red block into the gate on the right edge to clear the level.</li>
          <li>Drag with touch or mouse, or focus a block and use arrow keys.</li>
          <li>Use Undo, Reset, and Hints sparingly — earn up to 3 stars by beating par moves.</li>
        </ul>
        <button type="button" className="bex-link-btn" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}