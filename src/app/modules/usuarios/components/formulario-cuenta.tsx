import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { esquemaCuenta, type DatosCuenta } from '@shared/esquemas';
import { Boton } from '@components/boton';
import { Campo } from '@components/campo';
import { useRoles } from '../hooks/useUsuarios';
import type { Cuenta } from '../models/tipos';
import { SelectorRoles } from './selector-roles';

interface Props {
  cuenta?: Cuenta;
  guardando: boolean;
  alGuardar: (d: DatosCuenta) => void;
}

/** Alta o edición de una cuenta: datos y roles. El correo no cambia. */
export function FormularioCuenta({ cuenta, guardando, alGuardar }: Props) {
  const roles = useRoles();
  const { register, handleSubmit, control, formState } = useForm<DatosCuenta>({
    resolver: zodResolver(esquemaCuenta),
    defaultValues: {
      correo: cuenta?.correo ?? '',
      nombre: cuenta?.nombre ?? '',
      telefono: cuenta?.telefono ?? '',
      roles: cuenta?.roles.map(r => r.codigo) ?? [],
    },
  });
  return (
    <form className="space-y-4" onSubmit={handleSubmit(alGuardar)}>
      <Campo
        etiqueta="Correo institucional"
        type="email"
        readOnly={!!cuenta}
        {...register('correo')}
        error={formState.errors.correo?.message}
      />
      <Campo
        etiqueta="Nombre"
        {...register('nombre')}
        error={formState.errors.nombre?.message}
      />
      <Campo etiqueta="Celular" type="tel" {...register('telefono')} />
      <Controller
        control={control}
        name="roles"
        render={({ field }) => (
          <SelectorRoles
            roles={roles.data ?? []}
            valor={field.value}
            alCambiar={field.onChange}
            error={formState.errors.roles?.message}
          />
        )}
      />
      <Boton
        type="submit"
        variante="primario"
        className="w-full"
        ocupado={guardando}
      >
        Guardar
      </Boton>
    </form>
  );
}
