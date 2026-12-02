document.addEventListener('DOMContentLoaded', () => {
  // [Virtual Identity] Reads and validates the player's stored virtual identity session.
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
    // [Event-Driven Programming] Handles sign-out button click and clears both server HttpOnly cookie
    // ([Interoperability] via fetch POST /api/auth/logout) and client-side virtual identity.
    signOutButton.addEventListener('click', async () => {
      try {
        const apiBase = (window.location.protocol === 'file:' || (window.location.port && window.location.port !== '4000'))
          ? 'http://localhost:4000'
          : '';
        await fetch(`${apiBase}/api/auth/logout`, {
          method: 'POST',
          credentials: 'include'
        });
      } catch (error) {
        // Local session cleanup still signs the player out if the backend is offline.
      }
      localStorage.removeItem('nebula_user');
      window.location.href = 'login.html';
    });
  }
});
