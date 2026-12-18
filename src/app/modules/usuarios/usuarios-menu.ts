import { PermisosUsuarios } from './permisos';
import { URL_USUARIOS } from './urls';

export const menuUsuarios = {
  etiqueta: 'Usuarios',
  icono: '👥',
  url: URL_USUARIOS,
  access: [PermisosUsuarios.Gestionar],
};
