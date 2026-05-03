'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

type AutoSubmitSearchFormProps = {
  children: React.ReactNode
  className?: string
  debounceMs?: number
}

export default function AutoSubmitSearchForm({
  children,
  className,
  debounceMs = 400,
}: AutoSubmitSearchFormProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const formRef = useRef<HTMLFormElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const form = formRef.current
    if (!form) return

    const buildUrl = () => {
      const formData = new FormData(form)
      const params = new URLSearchParams(searchParams.toString())

      for (const [key] of Array.from(params.entries())) {
        params.delete(key)
      }

      for (const [key, value] of formData.entries()) {
        const texto = String(value ?? '').trim()

        if (texto) {
          params.set(key, texto)
        }
      }

      const query = params.toString()
      return query ? `${pathname}?${query}` : pathname
    }

    const triggerSubmit = () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }

      debounceRef.current = setTimeout(() => {
        router.replace(buildUrl(), { scroll: false })
      }, debounceMs)
    }

    const handleChange = (event: Event) => {
      const target = event.target as HTMLElement | null
      if (!target) return

      const tagName = target.tagName.toLowerCase()

      if (tagName === 'select' || tagName === 'input') {
        triggerSubmit()
      }
    }

    const handleKeyup = (event: Event) => {
      const target = event.target as HTMLInputElement | null
      if (!target) return

      if (target.tagName.toLowerCase() !== 'input') return
      if (target.type === 'date') return

      triggerSubmit()
    }

    form.addEventListener('change', handleChange)
    form.addEventListener('keyup', handleKeyup)

    return () => {
      form.removeEventListener('change', handleChange)
      form.removeEventListener('keyup', handleKeyup)

      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }
    }
  }, [debounceMs, pathname, router, searchParams])

  return (
    <form ref={formRef} className={className}>
      {children}
    </form>
  )
}