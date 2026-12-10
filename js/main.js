(function () {
  window.addEventListener('DOMContentLoaded', () => {
    WW.UI.init({
      onStart: () => WW.UI.showScreen('game'),
    });
  });
})();
