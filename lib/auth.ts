import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";

export type RolSistema = "superadmin" | "admin" | "usuario";

export type Perfil = {
  id: string;
  nombre: string | null;
  email: string | null;
  created_at: string | null;
  negocio_id: string | null;
  rol: RolSistema | string | null;
  activo: boolean;
  avatar_url?: string | null;
};

type NegocioMini = {
  id: string;
  nombre: string | null;
  activo: boolean;
};

export type NegocioContexto = {
  negocioId: string | null;
  negocioNombre: string | null;
  esModoSuperadminNegocio: boolean;
};

export function esSuperadmin(rol?: string | null) {
  return rol === "superadmin";
}

export function esAdmin(rol?: string | null) {
  return rol === "admin";
}

export function esUsuario(rol?: string | null) {
  return rol === "usuario";
}

export function esAdminOSuperadmin(rol?: string | null) {
  return esAdmin(rol) || esSuperadmin(rol);
}

async function ensureProfile(): Promise<Perfil | null> {
  const supabase = await createClient();
  const supabaseAdmin = createAdminClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: perfilExistente, error: perfilError } = await supabaseAdmin
    .from("perfiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (perfilError) {
    console.error("Error consultando perfil:", perfilError.message);
    return null;
  }

  let perfil = perfilExistente as Perfil | null;

  if (!perfil) {
    const { count: totalPerfiles, error: countError } = await supabaseAdmin
      .from("perfiles")
      .select("*", { count: "exact", head: true });

    if (countError) {
      console.error("Error validando perfiles existentes:", countError.message);
      return null;
    }

    const nombreDesdeMeta =
      (user.user_metadata?.nombre as string | undefined) ||
      (user.user_metadata?.full_name as string | undefined) ||
      "";

    if ((totalPerfiles ?? 0) === 0) {
      const { data: perfilCreado, error: insertError } = await supabaseAdmin
        .from("perfiles")
        .insert({
          id: user.id,
          nombre: nombreDesdeMeta,
          email: user.email ?? null,
          rol: "superadmin",
          activo: true,
        })
        .select("*")
        .single();

      if (insertError) {
        console.error("Error creando perfil inicial:", insertError.message);
        return null;
      }

      perfil = perfilCreado as Perfil;
    } else {
      console.error(
        "Usuario autenticado sin perfil. Por seguridad no se auto-creó perfil."
      );
      return null;
    }
  }

  if (!perfil.rol) {
    const { error: rolError } = await supabaseAdmin
      .from("perfiles")
      .update({ rol: "admin" })
      .eq("id", user.id);

    if (rolError) {
      console.error("Error asignando rol por defecto:", rolError.message);
    } else {
      perfil.rol = "admin";
    }
  }

  if (perfil.activo === null || perfil.activo === undefined) {
    const { error: activoError } = await supabaseAdmin
      .from("perfiles")
      .update({ activo: true })
      .eq("id", user.id);

    if (activoError) {
      console.error(
        "Error asignando estado activo por defecto:",
        activoError.message
      );
    } else {
      perfil.activo = true;
    }
  }

  if (!perfil.negocio_id && !esSuperadmin(perfil.rol)) {
    console.error("Usuario sin negocio asignado:", user.id);
    return null;
  }

  return perfil;
}

async function obtenerNegocioActivo(
  negocioId: string | null | undefined
): Promise<NegocioMini | null> {
  if (!negocioId) return null;

  const supabaseAdmin = createAdminClient();

  const { data, error } = await supabaseAdmin
    .from("negocios")
    .select("id, nombre, activo")
    .eq("id", negocioId)
    .maybeSingle();

  if (error) {
    console.error("Error consultando negocio:", error.message);
    return null;
  }

  return (data as NegocioMini | null) ?? null;
}

export async function getUser() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}

export async function requireUser() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const perfil = await ensureProfile();

  if (!perfil) {
    await supabase.auth.signOut();
    redirect("/login?error=acceso_no_autorizado");
  }

  if (perfil.activo === false) {
    await supabase.auth.signOut();
    redirect("/login?error=usuario_inactivo");
  }

  if (!esSuperadmin(perfil.rol)) {
    const negocio = await obtenerNegocioActivo(perfil.negocio_id);

    if (!negocio) {
      await supabase.auth.signOut();
      redirect("/login?error=negocio_no_valido");
    }

    if (negocio.activo === false) {
      await supabase.auth.signOut();
      redirect("/login?error=negocio_inactivo");
    }
  }

  return user;
}

export async function requireUserWithProfile() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const perfil = await ensureProfile();

  if (!perfil) {
    await supabase.auth.signOut();
    redirect("/login?error=acceso_no_autorizado");
  }

  if (perfil.activo === false) {
    await supabase.auth.signOut();
    redirect("/login?error=usuario_inactivo");
  }

  if (!esSuperadmin(perfil.rol)) {
    const negocio = await obtenerNegocioActivo(perfil.negocio_id);

    if (!negocio) {
      await supabase.auth.signOut();
      redirect("/login?error=negocio_no_valido");
    }

    if (negocio.activo === false) {
      await supabase.auth.signOut();
      redirect("/login?error=negocio_inactivo");
    }
  }

  return {
    user,
    perfil,
  };
}

export async function requireAdminOrSuperadmin() {
  const ctx = await requireUserWithProfile();

  if (!esAdminOSuperadmin(ctx.perfil.rol)) {
    redirect("/dashboard");
  }

  return ctx;
}

export async function requireSuperadmin() {
  const ctx = await requireUserWithProfile();

  if (!esSuperadmin(ctx.perfil.rol)) {
    redirect("/dashboard");
  }

  return ctx;
}