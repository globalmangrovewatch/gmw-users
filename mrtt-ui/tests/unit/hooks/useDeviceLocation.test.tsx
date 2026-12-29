import { act, renderHook } from '@testing-library/react'

import { toast } from '@/components/ui/toast'
import { useDeviceLocation } from '@/hooks/useDeviceLocation'
import language from '@/language'

vi.mock('@/components/ui/toast', () => ({ toast: { error: vi.fn<(message: string) => void>() } }))

const errors = language.projectAreaMap.locationErrors

type Success = PositionCallback
type Failure = PositionErrorCallback

const getCurrentPosition =
  vi.fn<(success: Success, failure?: Failure | null, options?: PositionOptions) => void>()

const positionError = (code: number) =>
  ({
    code,
    message: '',
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3
  }) as GeolocationPositionError

beforeEach(() => {
  vi.mocked(toast.error).mockClear()
  getCurrentPosition.mockReset()
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition }
  })
})

afterEach(() => {
  // @ts-expect-error -- jsdom has no geolocation; each test adds its own.
  delete navigator.geolocation
})

describe('useDeviceLocation', () => {
  it('finds the device, keeps the position and reports it', () => {
    const onFound = vi.fn<(location: { longitude: number; latitude: number }) => void>()
    const { result } = renderHook(() => useDeviceLocation())

    act(() => result.current.locate(onFound))
    expect(result.current.isLocating).toBe(true)
    // High accuracy asks for GPS, which works without a connection.
    expect(getCurrentPosition.mock.calls[0]![2]).toMatchObject({ enableHighAccuracy: true })

    act(() =>
      getCurrentPosition.mock.calls[0]![0]({
        coords: { longitude: -9.14, latitude: 38.72 }
      } as GeolocationPosition)
    )
    expect(result.current.isLocating).toBe(false)
    expect(result.current.location).toEqual({ longitude: -9.14, latitude: 38.72 })
    expect(onFound).toHaveBeenCalledWith({ longitude: -9.14, latitude: 38.72 })
    expect(toast.error).not.toHaveBeenCalled()
  })

  it.each([
    [1, errors.denied],
    [2, errors.unavailable],
    [3, errors.timeout]
  ])('says why the location could not be found (code %i)', (code, message) => {
    const onFound = vi.fn<(location: { longitude: number; latitude: number }) => void>()
    const { result } = renderHook(() => useDeviceLocation())

    act(() => result.current.locate(onFound))
    act(() => getCurrentPosition.mock.calls[0]![1]!(positionError(code)))

    expect(toast.error).toHaveBeenCalledWith(message)
    expect(result.current.isLocating).toBe(false)
    expect(result.current.location).toBeUndefined()
    expect(onFound).not.toHaveBeenCalled()
  })

  it('says so when the browser cannot find locations', () => {
    // @ts-expect-error -- a browser without geolocation
    delete navigator.geolocation
    const { result } = renderHook(() => useDeviceLocation())

    act(() => result.current.locate())

    expect(toast.error).toHaveBeenCalledWith(errors.unsupported)
    expect(result.current.isLocating).toBe(false)
  })
})
