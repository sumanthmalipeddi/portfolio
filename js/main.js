(function () {
  var nums = document.querySelectorAll(".views-badge .vb-num");
  if (!nums.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var fmt = new Intl.NumberFormat("en-IN");
  nums.forEach(function (el) {
    var target = parseInt(el.textContent.replace(/[^0-9]/g, ""), 10);
    if (!target) return;
    var start = performance.now();
    var duration = 1400;
    function tick(now) {
      var t = Math.min((now - start) / duration, 1);
      var eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      el.textContent = fmt.format(Math.round(target * eased));
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
})();

(function () {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (typeof Lenis === "undefined") return;

  var lenis = new Lenis({ lerp: 0.09, smoothWheel: true });

  function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);

  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var target = document.querySelector(a.getAttribute("href"));
      if (target) {
        e.preventDefault();
        lenis.scrollTo(target, { offset: -8 });
      }
    });
  });
})();
