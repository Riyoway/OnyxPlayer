const fallbackThumbnail = new URL('../assets/logo.svg', import.meta.url).href;

export function setThumbnail(image, value) {
  const url = typeof value === 'string' && /^https?:\/\//i.test(value) ? value : fallbackThumbnail;
  image.onerror = () => {
    image.onerror = null;
    image.src = fallbackThumbnail;
  };
  image.src = url;
}

export function setItemDetails(item, title, subtitle, thumbnail) {
  item.querySelector('.track-item-title').textContent = title ?? '';
  item.querySelector('.track-item-channel').textContent = subtitle ?? '';
  setThumbnail(item.querySelector('img'), thumbnail);
}
