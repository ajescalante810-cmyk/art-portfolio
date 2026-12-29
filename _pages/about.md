---
layout: single
title: "Artist Biography"
description: "Biography of painter Alexander (AJ) Escalante, whose large-scale oil paintings move between figuration and abstraction, beginning with the human body."
permalink: /about/
author_profile: false
hide_pagination: true
---

<style>
#page-title { display: none; }
.page__content > *:not(style):not(script) {
  opacity: 0;
  transform: translateY(20px);
  transition: opacity 0.6s ease, transform 0.6s ease;
}
.page__content > *.cv-fade-visible {
  opacity: 1;
  transform: translateY(0);
}

.page__content {
  position: relative;
}
.page__content .frozen-box-0 {
  position: absolute;
  left: -443px;
  top: 78px;
  margin: 0;
}
.page__content .frozen-text {
  margin-left: 27px;
}

@media (max-width: 1366px) {
  .page__content .frozen-box-0 {
    position: static;
    margin: 0 0 1.5rem;
  }
  .page__content .frozen-text {
    margin-left: 0;
  }
}
</style>

<div class="page-stack frozen-box-0">
  <img src="{{ '/assets/images/grace.webp' | relative_url }}" alt="Grace">
</div>

# Artist Biography
{: .frozen-text }

Alexander (AJ) Escalante (b. 2005) is a painter working between figuration and abstraction. His large-scale oil paintings begin with the human body, drawn from the Western canon and from images of his partner, a dancer and choreographer. As he layers paint and scrubs back through it, the figure breaks apart into color and gesture. He paints without his glasses, so forms blur when he steps back from the canvas. The paintings are loud, but they come from a need for quiet, and he leaves them unresolved so viewers can slow down and find their own meaning.
{: .frozen-text }

Escalante is completing a double major in Studio Art and Neuroscience at Connecticut College, where he is researching how the two fields interact. In spring 2026, he studied at the Siena Art Institute and exhibited at the Palazzo delle Papesse in Siena. He also made a body of work for Illarion Gershkovich's ballet score "The Undertaker", which premiered at the Royal College of Music in London that March.
{: .frozen-text }

In 2026, he was Curatorial Director of _Thresholds_, an exhibition of Connecticut College student work at Hygienic Art Galleries in New London, which also included his own work. He received the Marguerite Hanson Art Grant in 2026 and the Salvator Stephen Figliomeni Memorial Art Award in 2025.
{: .frozen-text }

<script>
document.addEventListener('DOMContentLoaded', function () {
  var els = document.querySelectorAll('.page__content > *:not(style):not(script)');
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('cv-fade-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });
  els.forEach(function (el) { observer.observe(el); });
});
</script>

{% include drag-editor.html %}
