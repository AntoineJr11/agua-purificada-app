import Link from 'next/link'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { esAdminOSuperadmin } from '@/lib/auth'
import { requireNegocioOperativo } from '@/lib/tenant'
import { createAdminClient } from '@/lib/supabase-admin'
import PrivateLayout from '../dashboard/_components/private-layout'
import ProductosClientView from './productos-client-view'

type SearchParams = Promise<{
  mensaje?: string
  editar?: string
}>

function formatearMonto(valor: number) {
  return Number(valor).toFixed(2)
}

function normalizarTextoPlano(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function parseId(value: FormDataEntryValue | null) {
  const numero = Number(value)
  return Number.isInteger(numero) && numero > 0 ? numero : null
}

function parseNonNegativeNumber(value: FormDataEntryValue | null) {
  const numero = Number(value)
  return Number.isFinite(numero) && numero >= 0 ? numero : null
}

async function registrarBitacoraProducto({
  adminId,
  negocioId,
  accion,
  descripcion,
}: {
  adminId: string
  negocioId: string
  accion: string
  descripcion: string
}) {
  try {
    const supabaseAdmin = createAdminClient()

    const { error } = await supabaseAdmin.from('bitacora_admin').insert([
      {
        admin_id: adminId,
        negocio_id: negocioId,
        accion,
        descripcion,
        usuario_objetivo_id: null,
        usuario_objetivo_email: null,
      },
    ])

    if (error) {
      console.error('Error guardando bitácora de producto:', error.message)
    }
  } catch (error) {
    console.error('Error inesperado guardando bitácora de producto:', error)
  }
}

async function productoTieneUso(
  supabase: ReturnType<typeof createAdminClient>,
  negocioId: string,
  productoId: number
) {
  const [{ data: pedidosViejos }, { data: pedidosDetalle }] = await Promise.all([
    supabase
      .from('pedidos')
      .select('id')
      .eq('producto_id', productoId)
      .eq('negocio_id', negocioId)
      .limit(1),
    supabase
      .from('pedido_detalle')
      .select('id')
      .eq('producto_id', productoId)
      .eq('negocio_id', negocioId)
      .limit(1),
  ])

  return Boolean(
    (pedidosViejos && pedidosViejos.length > 0) ||
      (pedidosDetalle && pedidosDetalle.length > 0)
  )
}

async function guardarProducto(formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  const adminId = perfil.id
  if (!adminId) {
    redirect('/productos?mensaje=no_autorizado')
  }

  const id = parseId(formData.get('id'))
  const nombre = String(formData.get('nombre') || '').trim()
  const precio = parseNonNegativeNumber(formData.get('precio'))
  const stock = parseNonNegativeNumber(formData.get('stock'))
  const nombreNormalizado = normalizarTextoPlano(nombre)

  if (!nombre || !nombreNormalizado || precio === null || stock === null) {
    redirect('/productos?mensaje=error_campos')
  }

  if (id) {
    const { data: productoAnterior, error: productoAnteriorError } =
      await supabase
        .from('productos')
        .select('id, nombre, precio, stock, nombre_normalizado')
        .eq('id', id)
        .eq('negocio_id', negocioId)
        .eq('eliminado', false)
        .maybeSingle()

    if (productoAnteriorError) {
      console.error(
        'Error buscando producto anterior:',
        productoAnteriorError.message
      )
      redirect('/productos?mensaje=error_guardar')
    }

    if (!productoAnterior) {
      redirect('/productos?mensaje=producto_no_encontrado')
    }

    const { data: productoDuplicado, error: productoDuplicadoError } =
      await supabase
        .from('productos')
        .select('id, nombre')
        .eq('negocio_id', negocioId)
        .eq('nombre_normalizado', nombreNormalizado)
        .eq('eliminado', false)
        .neq('id', id)
        .maybeSingle()

    if (productoDuplicadoError) {
      console.error(
        'Error validando producto duplicado:',
        productoDuplicadoError.message
      )
      redirect('/productos?mensaje=error_guardar')
    }

    if (productoDuplicado) {
      redirect('/productos?mensaje=producto_duplicado')
    }

    const tieneUso = await productoTieneUso(supabase, negocioId, id)

    if (tieneUso && !esAdminOSuperadmin(perfil.rol)) {
      redirect('/productos?mensaje=producto_bloqueado')
    }

    const { error: updateError } = await supabase
      .from('productos')
      .update({
        nombre,
        nombre_normalizado: nombreNormalizado,
        precio,
        stock,
      })
      .eq('id', id)
      .eq('negocio_id', negocioId)
      .eq('eliminado', false)

    if (updateError) {
      console.error('Error actualizando producto:', updateError.message)
      redirect('/productos?mensaje=error_guardar')
    }

    await registrarBitacoraProducto({
      adminId,
      negocioId,
      accion: 'actualizar_producto',
      descripcion: `Actualizó producto #${id}: "${
        productoAnterior.nombre ?? 'Sin nombre'
      }" → "${nombre}". Precio: Q ${formatearMonto(
        Number(productoAnterior.precio ?? 0)
      )} → Q ${formatearMonto(precio)}. Stock: ${Number(
        productoAnterior.stock ?? 0
      )} → ${stock}.`,
    })

    revalidatePath('/productos')
    revalidatePath('/pedidos')
    revalidatePath('/pagos')
    revalidatePath('/dashboard')
    revalidatePath('/bitacora')
    redirect('/productos?mensaje=actualizado')
  }

  const { data: productoDuplicado, error: productoDuplicadoError } =
    await supabase
      .from('productos')
      .select('id, nombre')
      .eq('negocio_id', negocioId)
      .eq('nombre_normalizado', nombreNormalizado)
      .eq('eliminado', false)
      .maybeSingle()

  if (productoDuplicadoError) {
    console.error(
      'Error validando producto duplicado al crear:',
      productoDuplicadoError.message
    )
    redirect('/productos?mensaje=error_guardar')
  }

  if (productoDuplicado) {
    redirect('/productos?mensaje=producto_duplicado')
  }

  const { data: productoCreado, error: createError } = await supabase
    .from('productos')
    .insert([
      {
        nombre,
        nombre_normalizado: nombreNormalizado,
        precio,
        stock,
        negocio_id: negocioId,
        activo: true,
        eliminado: false,
      },
    ])
    .select('id, nombre, precio, stock')
    .single()

  if (createError || !productoCreado) {
    console.error('Error creando producto:', createError?.message)
    redirect('/productos?mensaje=error_guardar')
  }

  await registrarBitacoraProducto({
    adminId,
    negocioId,
    accion: 'crear_producto',
    descripcion: `Creó producto #${productoCreado.id} "${productoCreado.nombre}" con precio Q ${formatearMonto(
      Number(productoCreado.precio)
    )} y stock ${productoCreado.stock}.`,
  })

  revalidatePath('/productos')
  revalidatePath('/pedidos')
  revalidatePath('/pagos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/productos?mensaje=creado')
}

async function eliminarProducto(formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/productos?mensaje=no_autorizado')
  }

  const adminId = perfil.id
  if (!adminId) {
    redirect('/productos?mensaje=no_autorizado')
  }

  const id = parseId(formData.get('id'))
  if (!id) {
    redirect('/productos?mensaje=error_eliminar')
  }

  const { data: productoActual, error: productoActualError } = await supabase
    .from('productos')
    .select('id, nombre, precio, stock')
    .eq('id', id)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .maybeSingle()

  if (productoActualError) {
    console.error('Error buscando producto a eliminar:', productoActualError.message)
    redirect('/productos?mensaje=error_eliminar')
  }

  if (!productoActual) {
    redirect('/productos?mensaje=producto_no_encontrado')
  }

  const tieneUso = await productoTieneUso(supabase, negocioId, id)

  if (tieneUso) {
    redirect('/productos?mensaje=producto_con_pedidos')
  }

  const { error: deleteError } = await supabase
    .from('productos')
    .update({
      eliminado: true,
      eliminado_at: new Date().toISOString(),
      eliminado_por: adminId,
      activo: false,
    })
    .eq('id', id)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)

  if (deleteError) {
    console.error('Error eliminando producto:', deleteError.message)
    redirect('/productos?mensaje=error_eliminar')
  }

  await registrarBitacoraProducto({
    adminId,
    negocioId,
    accion: 'eliminar_producto',
    descripcion: `Eliminó lógicamente producto #${id} "${
      productoActual.nombre ?? 'Sin nombre'
    }" con precio Q ${formatearMonto(Number(productoActual.precio ?? 0))} y stock ${
      productoActual.stock ?? 0
    }.`,
  })

  revalidatePath('/productos')
  revalidatePath('/pedidos')
  revalidatePath('/pagos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/productos?mensaje=eliminado')
}

export default async function ProductosPage({
  searchParams,
}: {
  searchParams?: SearchParams
}) {
  const supabase = createAdminClient()
  const { perfil, negocioId, enModoNegocio, negocio } =
    await requireNegocioOperativo()

  const params = await searchParams
  const mensaje = params?.mensaje
  const editarIdRaw = params?.editar ? Number(params.editar) : null
  const editarId =
    editarIdRaw && Number.isInteger(editarIdRaw) && editarIdRaw > 0
      ? editarIdRaw
      : null

  const { data: productosRaw, error } = await supabase
    .from('productos')
    .select('*')
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .order('id', { ascending: false })

  const todosLosProductos = productosRaw ?? []
  const productoEditar =
    editarId !== null
      ? todosLosProductos.find((p) => Number(p.id) === editarId) ?? null
      : null

  const esError =
    mensaje?.startsWith('error') ||
    mensaje === 'producto_con_pedidos' ||
    mensaje === 'producto_bloqueado' ||
    mensaje === 'producto_duplicado' ||
    mensaje === 'producto_no_encontrado' ||
    mensaje === 'no_autorizado'

  const puedeCrear = ['usuario', 'admin', 'superadmin'].includes(
    perfil.rol ?? ''
  )
  const puedeEliminar = esAdminOSuperadmin(perfil.rol)

  return (
    <PrivateLayout
      title="Productos"
      subtitle={
        enModoNegocio && negocio?.nombre
          ? `Gestión de productos de ${negocio.nombre}`
          : 'Administra el catálogo de productos del negocio'
      }
    >
      <div className="space-y-6">
        {mensaje && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              esError
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-green-200 bg-green-50 text-green-700'
            }`}
          >
            {mensaje === 'creado' && 'Producto creado correctamente'}
            {mensaje === 'actualizado' && 'Producto actualizado correctamente'}
            {mensaje === 'eliminado' &&
              'Producto eliminado correctamente del sistema'}
            {mensaje === 'error_campos' &&
              'Revisa los campos del producto antes de guardar'}
            {mensaje === 'error_guardar' &&
              'Ocurrió un error al guardar el producto'}
            {mensaje === 'error_eliminar' &&
              'Ocurrió un error al eliminar el producto'}
            {mensaje === 'producto_con_pedidos' &&
              'No puedes eliminar este producto porque tiene pedidos asociados'}
            {mensaje === 'producto_bloqueado' &&
              'Este producto ya fue usado y no puede ser editado por tu rol'}
            {mensaje === 'producto_duplicado' &&
              'Ya existe un producto con ese nombre dentro de este negocio'}
            {mensaje === 'producto_no_encontrado' &&
              'El producto ya no existe o no pertenece al negocio actual'}
            {mensaje === 'no_autorizado' &&
              'No tienes permisos para realizar esta acción'}
          </div>
        )}

        {puedeCrear && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              {productoEditar ? 'Editar producto' : 'Crear producto'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {productoEditar
                ? 'Actualiza la información del producto seleccionado.'
                : 'Registra un nuevo producto dentro del negocio actual.'}
            </p>

            <form
              action={guardarProducto}
              className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4"
            >
              <input type="hidden" name="id" value={productoEditar?.id ?? ''} />

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Nombre
                </label>
                <input
                  name="nombre"
                  type="text"
                  placeholder="Nombre del producto"
                  defaultValue={productoEditar?.nombre ?? ''}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Precio
                </label>
                <input
                  name="precio"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Precio"
                  defaultValue={productoEditar?.precio ?? ''}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Stock
                </label>
                <input
                  name="stock"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Stock"
                  defaultValue={productoEditar?.stock ?? ''}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                  required
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  {productoEditar ? 'Actualizar producto' : 'Agregar producto'}
                </button>
              </div>
            </form>

            {productoEditar && (
              <div className="mt-4">
                <Link
                  href="/productos"
                  className="inline-flex rounded-xl bg-slate-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
                >
                  Cancelar edición
                </Link>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Error: {error.message}
          </div>
        )}

        <ProductosClientView
          productos={todosLosProductos}
          puedeCrear={puedeCrear}
          puedeEliminar={puedeEliminar}
          editarId={editarId}
          basePath="/productos"
          eliminarProductoAction={eliminarProducto}
        />
      </div>
    </PrivateLayout>
  )
}