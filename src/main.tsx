import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ProveedorSesion } from '@common/sesion/contexto-sesion';
import { ProveedorAvisos } from '@components/avisos';
import { ProveedorConfirmar } from '@components/confirmar';
import { App } from './app/app';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 15_000 },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ProveedorAvisos>
        <ProveedorConfirmar>
          <ProveedorSesion>
            <App />
          </ProveedorSesion>
        </ProveedorConfirmar>
      </ProveedorAvisos>
    </QueryClientProvider>
  </StrictMode>,
);
