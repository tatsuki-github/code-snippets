const IMAGE_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

/** クリップボード貼り付け（スクリーンショット等）から画像 File を取り出す */
export function imageFilesFromClipboard(
  clipboardData: DataTransfer | null,
): File[] {
  if (!clipboardData?.items?.length) return []

  const files: File[] = []
  let imageIndex = 0

  for (const item of clipboardData.items) {
    if (item.kind !== 'file') continue
    const blob = item.getAsFile()
    if (!blob || !blob.type.startsWith('image/')) continue

    const ext = IMAGE_EXT[blob.type] ?? 'png'
    const hasUsableName =
      blob.name && blob.name !== 'image.png' && !blob.name.startsWith('blob')
    const name = hasUsableName
      ? blob.name
      : `screenshot-${Date.now()}${imageIndex > 0 ? `-${imageIndex}` : ''}.${ext}`
    imageIndex += 1

    files.push(new File([blob], name, { type: blob.type }))
  }

  return files
}

export function isImageFileName(name: string): boolean {
  return /\.(png|jpe?g|gif|webp)$/i.test(name)
}
