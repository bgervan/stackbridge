import type { FetchError } from 'ofetch'

/** Shows API errors (createError messages) as toasts. */
export function useApiError() {
  const toast = useToast()
  return (error: unknown, title = 'Something went wrong') => {
    const message = (error as FetchError<{ message?: string }>)?.data?.message ?? (error as Error)?.message
    toast.add({ title, description: message, color: 'error', icon: 'i-lucide-circle-x' })
  }
}
