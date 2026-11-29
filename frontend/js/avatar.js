window.setDiceBearAvatar = function (avatarElement, username) {
  if (!avatarElement || !username) return;

  const image = document.createElement('img');
  image.className = 'dicebear-avatar-image';
  image.alt = '';
  image.referrerPolicy = 'no-referrer';
  image.src = `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(username)}`;
  image.addEventListener('error', () => image.remove(), { once: true });
  avatarElement.appendChild(image);
};
