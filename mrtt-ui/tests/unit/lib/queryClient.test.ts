import { ApiError } from '@/lib/api'
import { removePersistedQueries } from '@/lib/offline/queryPersistence'
import { makeQueryClient } from '@/lib/queryClient'

vi.mock('@/lib/offline/queryPersistence', () => ({
  removePersistedQueries: vi.fn<typeof removePersistedQueries>(async () => {}),
  clearPersistedQueries: vi.fn<() => Promise<void>>(async () => {})
}))

describe('makeQueryClient', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it.each([403, 404])(
    'drops a site’s data, on the device too, when the API refuses it with %i',
    async (status) => {
      const queryClient = makeQueryClient()
      queryClient.setQueryData(['sites', '1', 'registration'], ['answer'])
      queryClient.setQueryData(['sites', '2', 'registration'], ['other site'])

      await queryClient
        .fetchQuery({
          queryKey: ['sites', '1'],
          queryFn: () => Promise.reject(new ApiError(status, {}))
        })
        .catch(() => {})

      expect(queryClient.getQueryData(['sites', '1', 'registration'])).toBeUndefined()
      expect(queryClient.getQueryData(['sites', '2', 'registration'])).toEqual(['other site'])
      // The refused query stays, so the page can say the site does not exist.
      expect(queryClient.getQueryState(['sites', '1'])?.status).toBe('error')
      expect(removePersistedQueries).toHaveBeenCalledWith(['sites', '1'])
    }
  )

  it('keeps a site’s data when a request fails for another reason', async () => {
    const queryClient = makeQueryClient()
    queryClient.setQueryData(['sites', '1', 'registration'], ['answer'])

    await queryClient
      .fetchQuery({
        queryKey: ['sites', '1'],
        queryFn: () => Promise.reject(new ApiError(500, {}))
      })
      .catch(() => {})

    expect(queryClient.getQueryData(['sites', '1', 'registration'])).toEqual(['answer'])
    expect(removePersistedQueries).not.toHaveBeenCalled()
  })
})
