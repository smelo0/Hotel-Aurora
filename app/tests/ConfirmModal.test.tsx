import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConfirmModal } from '../src/components/ConfirmModal';

describe('ConfirmModal', () => {
  it('no renderiza nada cuando isOpen es false', () => {
    const { container } = render(
      <ConfirmModal
        isOpen={false}
        title="Confirmar cancelación"
        message="¿Deseas continuar?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('muestra título, mensaje y dispara callbacks de confirmar y cancelar', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        title="Cancelar reserva"
        message="Esta acción aplicará la política de reembolso."
        confirmText="Confirmar"
        cancelText="Volver"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText('Cancelar reserva')).toBeInTheDocument();
    expect(screen.getByText('Esta acción aplicará la política de reembolso.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('deshabilita botones mientras isLoading es true', () => {
    render(
      <ConfirmModal
        isOpen={true}
        title="Procesando"
        message="Espere un momento"
        isLoading={true}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons[0]).toBeDisabled();
    expect(buttons[1]).toBeDisabled();
  });
});
