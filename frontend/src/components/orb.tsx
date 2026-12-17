export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

export function Orb({ state = 'idle', size = 200, className = '' }: { state?: OrbState; size?: number; className?: string }) {
  return (
    <div className={`orb shrink-0 ${className}`} data-state={state} style={{ width: size, height: size }} aria-hidden>
      <i /><i /><i />
    </div>
  );
}
