import { useLayoutEffect } from 'react';

// As classes de estado que o site.css lê na moldura da página (#app): cada tela liga a sua.
export function useAppClass(name: string, on: boolean): void {
  useLayoutEffect(() => {
    document.getElementById('app')?.classList.toggle(name, on);
    return () => document.getElementById('app')?.classList.remove(name);
  }, [name, on]);
}
