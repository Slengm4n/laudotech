// src/lib/imagem.ts
// Comprime fotos no próprio navegador antes de salvar.
// Uma foto de celular (3–5 MB) vira ~150 KB, o que mantém o autosave da
// vistoria rápido mesmo com internet ruim em campo.

export async function comprimirImagem(file: File, ladoMaximo = 1280, qualidade = 0.72): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = url
    })

    const escala = Math.min(1, ladoMaximo / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * escala)
    canvas.height = Math.round(img.height * escala)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas indisponível')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', qualidade)
  } finally {
    URL.revokeObjectURL(url)
  }
}
