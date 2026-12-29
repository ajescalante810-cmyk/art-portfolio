---
layout: single
title: Paintings
description: "Browse original oil paintings by Alexander (AJ) Escalante, organized by year."
permalink: /paintings/
author_profile: false
hide_pagination: true
classes: ruled ruled--wide
---

<style>#page-title { display: none; }</style>

<div class="rows">
{% assign years = "2026,2025,2024,2023" | split: "," %}
{% for year in years %}
  {% assign works = site.gallery | where: "year", year %}
  <a class="row row--big" href="{{ '/paintings/' | append: year | append: '/' | relative_url }}">
    <span>{{ year }}</span>
    <span class="row__aside">{{ works.size }} {% if works.size == 1 %}painting{% else %}paintings{% endif %}</span>
  </a>
{% endfor %}
</div>
