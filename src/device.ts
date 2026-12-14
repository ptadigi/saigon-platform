const params = new URLSearchParams(location.search)

export const isMobile =
  params.get('mobile') === '1' ||
  (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)

export function pixelRatio() {
  return Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2)
}
