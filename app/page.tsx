import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { esAdminOSuperadmin } from "@/lib/auth";
import { requireNegocioOperativo } from "@/lib/tenant";
import PrivateLayout from "./dashboard/_components/private-layout";
import { createAdminClient } from "@/lib/supabase-admin";
import ClientesClientView from "./clientes-client-view";

type SearchParams = Promise<{
  mensaje?: string;
  editar?: string;
}>;

function normalizarNit(valor: string) {
  return valor
    .replace(/[^0-9kKcfCF]/g, "")
    .toLowerCase()
    .trim();
}

function parseId(value: FormDataEntryValue | null) {
  const numero = Number(value);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

async function registrarBitacoraAdmin({
  adminId,
  negocioId,
  accion,
  descripcion,
  usuarioObjetivoId = null,
  usuarioObjetivoEmail = null,
}: {
  adminId: string;
  negocioId: string;
  accion: string;
  descripcion: string;
  usuarioObjetivoId?: string | null;
  usuarioObjetivoEmail?: string | null;
}) {
  try {
    const supabaseAdmin = createAdminClient();

    await supabaseAdmin.from("bitacora_admin").insert([
      {
        admin_id: adminId,
        negocio_id: negocioId,
        accion,
        descripcion,
        usuario_objetivo_id: usuarioObjetivoId,
        usuario_objetivo_email: usuarioObjetivoEmail,
      },
    ]);
  } catch (error) {
    console.error("Error registrando bitácora admin:", error);
  }
}

async function asegurarClienteCF() {
  const supabaseAdmin = createAdminClient();
  const { negocioId } = await requireNegocioOperativo();

  const { data: cfExistente, error: cfError } = await supabaseAdmin
    .from("clientes")
    .select("id")
    .eq("negocio_id", negocioId)
    .eq("nit_normalizado", "cf")
    .maybeSingle();

  if (cfError) {
    console.error("Error validando cliente CF:", cfError.message);
    return;
  }

  if (!cfExistente) {
    const { error: insertError } = await supabaseAdmin.from("clientes").insert([
      {
        nombre: "Consumidor Final",
        nit: "CF",
        nit_normalizado: "cf",
        telefono: null,
        direccion: null,
        negocio_id: negocioId,
      },
    ]);

    if (insertError) {
      console.error(
        "Error creando cliente CF automático:",
        insertError.message,
      );
    }
  }
}

async function guardarCliente(formData: FormData) {
  "use server";

  const supabase = createAdminClient();
  const { perfil, negocioId } = await requireNegocioOperativo();

  await asegurarClienteCF();

  const adminId = perfil.id;
  if (!adminId) {
    redirect("/?mensaje=no_autorizado");
  }

  const id = parseId(formData.get("id"));
  const nombre = String(formData.get("nombre") || "").trim();
  const nit = String(formData.get("nit") || "").trim();
  const telefono = String(formData.get("telefono") || "").trim();
  const direccion = String(formData.get("direccion") || "").trim();

  if (!nombre) {
    redirect("/?mensaje=error");
  }

  const nitNormalizado = nit ? normalizarNit(nit) : null;

  if (nit && !nitNormalizado) {
    redirect("/?mensaje=nit_invalido");
  }

  if (id) {
    const { data: clienteActual, error: clienteActualError } = await supabase
      .from("clientes")
      .select("id, nombre, nit, nit_normalizado, telefono, direccion")
      .eq("id", id)
      .eq("negocio_id", negocioId)
      .maybeSingle();

    if (clienteActualError) {
      console.error(
        "Error obteniendo cliente actual:",
        clienteActualError.message,
      );
      redirect("/?mensaje=error");
    }

    if (!clienteActual) {
      redirect("/?mensaje=cliente_no_encontrado");
    }

    if (clienteActual.nit_normalizado === "cf") {
      redirect("/?mensaje=cf_protegido");
    }

    const { data: pedidos, error: pedidosError } = await supabase
      .from("pedidos")
      .select("id")
      .eq("cliente_id", id)
      .eq("negocio_id", negocioId)
      .limit(1);

    if (pedidosError) {
      console.error(
        "Error validando pedidos del cliente:",
        pedidosError.message,
      );
      redirect("/?mensaje=error");
    }

    const tienePedidos = Boolean(pedidos && pedidos.length > 0);

    if (tienePedidos && !esAdminOSuperadmin(perfil.rol)) {
      redirect("/?mensaje=cliente_bloqueado");
    }

    if (nitNormalizado) {
      const { data: clienteDuplicado, error: clienteDuplicadoError } =
        await supabase
          .from("clientes")
          .select("id")
          .eq("negocio_id", negocioId)
          .eq("nit_normalizado", nitNormalizado)
          .neq("id", id)
          .maybeSingle();

      if (clienteDuplicadoError) {
        console.error(
          "Error validando NIT duplicado:",
          clienteDuplicadoError.message,
        );
        redirect("/?mensaje=error");
      }

      if (clienteDuplicado) {
        redirect("/?mensaje=nit_duplicado");
      }
    }

    const { error: updateError } = await supabase
      .from("clientes")
      .update({
        nombre,
        nit: nit || null,
        nit_normalizado: nitNormalizado,
        telefono: telefono || null,
        direccion: direccion || null,
      })
      .eq("id", id)
      .eq("negocio_id", negocioId);

    if (updateError) {
      console.error("Error actualizando cliente:", updateError.message);
      redirect("/?mensaje=error");
    }

    await registrarBitacoraAdmin({
      adminId,
      negocioId,
      accion: "actualizar_cliente",
      descripcion: `Actualizó cliente #${id}: "${clienteActual.nombre ?? "-"}" → "${nombre}". NIT: ${clienteActual.nit ?? "-"} → ${nit || "-"}. Teléfono: ${clienteActual.telefono ?? "-"} → ${telefono || "-"}. Dirección: ${clienteActual.direccion ?? "-"} → ${direccion || "-"}.`,
      usuarioObjetivoId: null,
      usuarioObjetivoEmail: null,
    });

    revalidatePath("/");
    revalidatePath("/dashboard");
    revalidatePath("/bitacora");
    redirect("/?mensaje=actualizado");
  }

  if (nitNormalizado) {
    const { data: clienteDuplicado, error: clienteDuplicadoError } =
      await supabase
        .from("clientes")
        .select("id")
        .eq("negocio_id", negocioId)
        .eq("nit_normalizado", nitNormalizado)
        .maybeSingle();

    if (clienteDuplicadoError) {
      console.error(
        "Error validando NIT duplicado al crear:",
        clienteDuplicadoError.message,
      );
      redirect("/?mensaje=error");
    }

    if (clienteDuplicado) {
      redirect("/?mensaje=nit_duplicado");
    }
  }

  const { data: clienteCreado, error: createError } = await supabase
    .from("clientes")
    .insert([
      {
        nombre,
        nit: nit || null,
        nit_normalizado: nitNormalizado,
        telefono: telefono || null,
        direccion: direccion || null,
        negocio_id: negocioId,
      },
    ])
    .select("id")
    .single();

  if (createError || !clienteCreado) {
    console.error("Error creando cliente:", createError?.message);
    redirect("/?mensaje=error");
  }

  await registrarBitacoraAdmin({
    adminId,
    negocioId,
    accion: "crear_cliente",
    descripcion: `Creó cliente #${clienteCreado.id}: "${nombre}"${nit ? ` con NIT ${nit}` : " sin NIT"}.`,
    usuarioObjetivoId: null,
    usuarioObjetivoEmail: null,
  });

  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/bitacora");
  redirect("/?mensaje=creado");
}

async function eliminarCliente(formData: FormData) {
  "use server";

  const supabase = createAdminClient();
  const { perfil, negocioId } = await requireNegocioOperativo();

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect("/?mensaje=no_autorizado");
  }

  const adminId = perfil.id;
  if (!adminId) {
    redirect("/?mensaje=no_autorizado");
  }

  const id = parseId(formData.get("id"));
  if (!id) {
    redirect("/?mensaje=error");
  }

  const { data: clienteActual, error: clienteActualError } = await supabase
    .from("clientes")
    .select("id, nombre, nit, nit_normalizado")
    .eq("id", id)
    .eq("negocio_id", negocioId)
    .maybeSingle();

  if (clienteActualError) {
    console.error(
      "Error obteniendo cliente a eliminar:",
      clienteActualError.message,
    );
    redirect("/?mensaje=error");
  }

  if (!clienteActual) {
    redirect("/?mensaje=cliente_no_encontrado");
  }

  if (clienteActual.nit_normalizado === "cf") {
    redirect("/?mensaje=cf_protegido");
  }

  const { data: pedidos, error: pedidosError } = await supabase
    .from("pedidos")
    .select("id")
    .eq("cliente_id", id)
    .eq("negocio_id", negocioId)
    .limit(1);

  if (pedidosError) {
    console.error("Error validando pedidos del cliente:", pedidosError.message);
    redirect("/?mensaje=error");
  }

  if (pedidos && pedidos.length > 0) {
    redirect("/?mensaje=cliente_con_pedidos");
  }

  const { error: deleteError } = await supabase
    .from("clientes")
    .delete()
    .eq("id", id)
    .eq("negocio_id", negocioId);

  if (deleteError) {
    console.error("Error eliminando cliente:", deleteError.message);
    redirect("/?mensaje=error");
  }

  await registrarBitacoraAdmin({
    adminId,
    negocioId,
    accion: "eliminar_cliente",
    descripcion: `Eliminó cliente #${id}: "${clienteActual.nombre ?? "-"}"${clienteActual.nit ? ` con NIT ${clienteActual.nit}` : ""}.`,
    usuarioObjetivoId: null,
    usuarioObjetivoEmail: null,
  });

  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/bitacora");
  redirect("/?mensaje=eliminado");
}

export default async function ClientesPage({
  searchParams,
}: {
  searchParams?: SearchParams;
}) {
  await asegurarClienteCF();

  const supabase = createAdminClient();
  const { perfil, negocioId, enModoNegocio, negocio } =
    await requireNegocioOperativo();

  const params = await searchParams;
  const mensaje = params?.mensaje;

  const editarIdRaw = params?.editar ? Number(params.editar) : null;
  const editarId =
    editarIdRaw && Number.isInteger(editarIdRaw) && editarIdRaw > 0
      ? editarIdRaw
      : null;

  const { data: clientesRaw, error } = await supabase
    .from("clientes")
    .select("*")
    .eq("negocio_id", negocioId)
    .order("id", { ascending: false });

  const todosLosClientes = clientesRaw ?? [];
  const clienteEditar =
    editarId !== null
      ? (todosLosClientes.find((c) => Number(c.id) === editarId) ?? null)
      : null;

  const esError =
    mensaje?.startsWith("error") ||
    mensaje === "cliente_con_pedidos" ||
    mensaje === "cliente_bloqueado" ||
    mensaje === "no_autorizado" ||
    mensaje === "nit_duplicado" ||
    mensaje === "nit_invalido" ||
    mensaje === "cf_protegido" ||
    mensaje === "cliente_no_encontrado";

  const puedeCrear = ["usuario", "admin", "superadmin"].includes(
    perfil.rol ?? "",
  );
  const puedeEliminar = esAdminOSuperadmin(perfil.rol);

  return (
    <PrivateLayout
      title="Clientes"
      subtitle={
        enModoNegocio && negocio?.nombre
          ? `Gestión de clientes de ${negocio.nombre}`
          : "Administra el registro de clientes del negocio"
      }
    >
      <div className="space-y-6">
        {mensaje && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              esError
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-green-200 bg-green-50 text-green-700"
            }`}
          >
            {mensaje === "creado" && "Cliente creado correctamente"}
            {mensaje === "actualizado" && "Cliente actualizado correctamente"}
            {mensaje === "eliminado" && "Cliente eliminado correctamente"}
            {mensaje === "error" && "Ocurrió un error al procesar la solicitud"}
            {mensaje === "cliente_con_pedidos" &&
              "No puedes eliminar este cliente porque tiene pedidos asociados"}
            {mensaje === "cliente_bloqueado" &&
              "Este cliente ya tiene pedidos y no puede ser editado por tu rol"}
            {mensaje === "no_autorizado" &&
              "No tienes permisos para realizar esta acción"}
            {mensaje === "nit_duplicado" &&
              "Ya existe un cliente con ese NIT en este negocio"}
            {mensaje === "nit_invalido" && "El NIT ingresado no es válido"}
            {mensaje === "cf_protegido" &&
              "El cliente Consumidor Final está protegido y no puede modificarse ni eliminarse"}
            {mensaje === "cliente_no_encontrado" &&
              "El cliente ya no existe o no pertenece al negocio actual"}
          </div>
        )}

        {puedeCrear && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              {clienteEditar ? "Editar cliente" : "Registrar cliente"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {clienteEditar
                ? "Actualiza la información del cliente seleccionado."
                : "Agrega un nuevo cliente al negocio actual."}
            </p>

            <form
              action={guardarCliente}
              className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-5"
            >
              <input type="hidden" name="id" value={clienteEditar?.id ?? ""} />

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Nombre
                </label>
                <input
                  name="nombre"
                  type="text"
                  placeholder="Nombre del cliente"
                  defaultValue={clienteEditar?.nombre ?? ""}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  NIT
                </label>
                <input
                  name="nit"
                  type="text"
                  placeholder="Opcional"
                  defaultValue={clienteEditar?.nit ?? ""}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Teléfono
                </label>
                <input
                  name="telefono"
                  type="text"
                  placeholder="Opcional"
                  defaultValue={clienteEditar?.telefono ?? ""}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Dirección
                </label>
                <input
                  name="direccion"
                  type="text"
                  placeholder="Opcional"
                  defaultValue={clienteEditar?.direccion ?? ""}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  {clienteEditar ? "Actualizar cliente" : "Guardar cliente"}
                </button>
              </div>
            </form>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Error: {error.message}
          </div>
        )}

        <ClientesClientView
          clientes={todosLosClientes}
          perfilRol={perfil.rol}
          puedeEliminar={puedeEliminar}
          editarId={editarId}
          basePath="/"
          eliminarClienteAction={eliminarCliente}
        />
      </div>
    </PrivateLayout>
  );
}
