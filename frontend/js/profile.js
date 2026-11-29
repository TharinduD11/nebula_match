document.addEventListener('DOMContentLoaded', () => {
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem('nebula_user') || 'null');
  } catch (error) {
    localStorage.removeItem('nebula_user');
  }

  if (!user || !user.username || !user.isAuthenticated) {
    window.location.replace('login.html?redirect=profile.html');
    return;
  }

  const username = document.getElementById('profileUsername');
  const avatar = document.getElementById('profileAvatar');
  const signOutButton = document.getElementById('profileSignOutBtn');

  if (username) username.textContent = user.username;
  if (avatar) {
    avatar.textContent = user.username.charAt(0).toUpperCase();
    window.setDiceBearAvatar(avatar, user.username);
  }

  if (signOutButton) {
    signOutButton.addEventListener('click', () => {
      localStorage.removeItem('nebula_user');
      window.location.href = 'login.html';
    });
  }
});
