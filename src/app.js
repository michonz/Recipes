(() => {
  "use strict";

  const ORDER_STORAGE_KEY = "recipes_order_v1";
  const GENRE_ORDER_STORAGE_KEY = "recipes_genre_order_v1";

  const state = {
    recipes: [],
    defaultGenres: [],
    recipeOrder: [],
    genreOrder: [],
    draggedId: null,
    draggedGenre: null,
    activeId: null,
    query: "",
    openGenres: new Set(),
  };

  const els = {
    sidebar: document.getElementById("sidebar"),
    overlay: document.getElementById("overlay"),
    menuOpenBtn: document.getElementById("menu-open-btn"),
    menuCloseBtn: document.getElementById("menu-close-btn"),
    homeLink: document.getElementById("home-link"),
    mobileHomeLink: document.getElementById("mobile-home-link"),
    searchInput: document.getElementById("search-input"),
    searchClearBtn: document.getElementById("search-clear-btn"),
    accordionAll: document.getElementById("accordion-all"),
    accordionGenres: document.getElementById("accordion-genres"),
    allCount: document.getElementById("all-count"),
    genreCount: document.getElementById("genre-count"),
    allRecipeList: document.getElementById("all-recipe-list"),
    genreList: document.getElementById("genre-list"),
    noResults: document.getElementById("no-results"),
    content: document.getElementById("content"),
    recipeView: document.getElementById("recipe-view"),
    recipeTitle: document.getElementById("recipe-title"),
    recipeGenres: document.getElementById("recipe-genres"),
    recipeBody: document.getElementById("recipe-body"),
    homeView: document.getElementById("home-view"),
    homeSummary: document.getElementById("home-summary"),
    homeGenres: document.getElementById("home-genres"),
    homeRecipeList: document.getElementById("home-recipe-list"),
    errorState: document.getElementById("error-state"),
  };

  function isMobile() {
    return window.matchMedia("(max-width: 768px)").matches;
  }

  function openDrawer() {
    els.sidebar.classList.add("open");
    els.overlay.hidden = false;
    els.menuOpenBtn.setAttribute("aria-expanded", "true");
  }

  function closeDrawer() {
    els.sidebar.classList.remove("open");
    els.overlay.hidden = true;
    els.menuOpenBtn.setAttribute("aria-expanded", "false");
  }

  function sortRecipesJa(list) {
    return [...list].sort((a, b) => a.title.localeCompare(b.title, "ja"));
  }

  function loadOrder() {
    try {
      const raw = localStorage.getItem(ORDER_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveOrder() {
    try {
      localStorage.setItem(
        ORDER_STORAGE_KEY,
        JSON.stringify(state.recipeOrder)
      );
    } catch {
      // ignore storage errors
    }
  }

  function syncOrderWithRecipes() {
    const validIds = new Set(state.recipes.map((r) => r.id));
    const nextOrder = state.recipeOrder.filter((id) => validIds.has(id));
    const seen = new Set(nextOrder);

    for (const recipe of sortRecipesJa(state.recipes)) {
      if (!seen.has(recipe.id)) {
        nextOrder.push(recipe.id);
        seen.add(recipe.id);
      }
    }

    state.recipeOrder = nextOrder;
  }

  function sortRecipesByOrder(list) {
    const pos = new Map();
    state.recipeOrder.forEach((id, index) => pos.set(id, index));

    return [...list].sort((a, b) => {
      const ia = pos.has(a.id) ? pos.get(a.id) : Number.MAX_SAFE_INTEGER;
      const ib = pos.has(b.id) ? pos.get(b.id) : Number.MAX_SAFE_INTEGER;
      if (ia !== ib) return ia - ib;
      return a.title.localeCompare(b.title, "ja");
    });
  }

  function moveRecipeToTop(id) {
    state.recipeOrder = [id, ...state.recipeOrder.filter((item) => item !== id)];
    saveOrder();
  }

  function moveRecipeRelative(draggedId, targetId, placeAfter) {
    if (!draggedId || !targetId || draggedId === targetId) return;

    const filtered = state.recipeOrder.filter((item) => item !== draggedId);
    const targetIndex = filtered.indexOf(targetId);
    if (targetIndex === -1) return;

    const insertIndex = placeAfter ? targetIndex + 1 : targetIndex;
    filtered.splice(insertIndex, 0, draggedId);
    state.recipeOrder = filtered;
    saveOrder();

    renderSidebar();
    if (!els.homeView.hidden) {
      renderHome();
    }
  }

  function loadGenreOrder() {
    try {
      const raw = localStorage.getItem(GENRE_ORDER_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveGenreOrder() {
    try {
      localStorage.setItem(
        GENRE_ORDER_STORAGE_KEY,
        JSON.stringify(state.genreOrder)
      );
    } catch {
      // ignore storage errors
    }
  }

  function getOrderedGenres(recipes) {
    const present = new Set();
    for (const r of recipes) {
      for (const g of r.genres) {
        present.add(g);
      }
    }

    const ordered = [];
    for (const g of state.genreOrder) {
      if (present.has(g)) {
        ordered.push(g);
        present.delete(g);
      }
    }

    for (const g of state.defaultGenres) {
      if (present.has(g)) {
        ordered.push(g);
        present.delete(g);
      }
    }

    const extras = [...present].sort((a, b) => a.localeCompare(b, "ja"));
    return [...ordered, ...extras];
  }

  function moveGenreRelative(draggedGenre, targetGenre, placeAfter) {
    if (!draggedGenre || !targetGenre || draggedGenre === targetGenre) return;

    const currentOrder = getOrderedGenres(state.recipes);
    const filtered = currentOrder.filter((item) => item !== draggedGenre);
    const targetIndex = filtered.indexOf(targetGenre);
    if (targetIndex === -1) return;

    const insertIndex = placeAfter ? targetIndex + 1 : targetIndex;
    filtered.splice(insertIndex, 0, draggedGenre);
    state.genreOrder = filtered;
    saveGenreOrder();

    renderSidebar();
    if (!els.homeView.hidden) {
      renderHome();
    }
  }

  function filterRecipes(query) {
    const terms = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    if (terms.length === 0) {
      return state.recipes;
    }

    return state.recipes.filter((recipe) => {
      const target = recipe.searchText.toLowerCase();
      return terms.every((term) => target.includes(term));
    });
  }

  function clearDragClasses() {
    const items = els.sidebar.querySelectorAll(".recipe-link, .genre-summary");
    for (const el of items) {
      el.classList.remove("dragging", "drag-over-top", "drag-over-bottom");
    }
  }

  function createRecipeButton(recipe) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "recipe-link";
    btn.dataset.recipeId = recipe.id;

    const textSpan = document.createElement("span");
    textSpan.className = "recipe-link-text";
    textSpan.textContent = recipe.title;
    btn.appendChild(textSpan);

    if (recipe.id === state.activeId) {
      btn.classList.add("active");
    }

    function startScroll() {
      const overflow = textSpan.scrollWidth - textSpan.clientWidth;
      if (overflow > 2) {
        const duration = Math.max(1.2, overflow / 55);
        btn.style.setProperty("--scroll-distance", `-${overflow + 8}px`);
        btn.style.setProperty("--scroll-duration", `${duration.toFixed(2)}s`);
        btn.classList.add("is-scrolling");
      }
    }

    function stopScroll() {
      btn.classList.remove("is-scrolling");
      btn.style.removeProperty("--scroll-distance");
      btn.style.removeProperty("--scroll-duration");
    }

    btn.addEventListener("mouseenter", startScroll);
    btn.addEventListener("mouseleave", stopScroll);

    const isSearching = state.query.trim().length > 0;
    if (!isSearching) {
      btn.draggable = true;

      btn.addEventListener("dragstart", (event) => {
        stopScroll();
        state.draggedId = recipe.id;
        btn.classList.add("dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", recipe.id);
        }
      });

      btn.addEventListener("dragover", (event) => {
        if (!state.draggedId || state.draggedId === recipe.id) return;
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
        const rect = btn.getBoundingClientRect();
        const isBottom = event.clientY > rect.top + rect.height / 2;
        btn.classList.toggle("drag-over-top", !isBottom);
        btn.classList.toggle("drag-over-bottom", isBottom);
      });

      btn.addEventListener("dragleave", () => {
        btn.classList.remove("drag-over-top", "drag-over-bottom");
      });

      btn.addEventListener("drop", (event) => {
        event.preventDefault();
        const draggedId =
          state.draggedId ||
          (event.dataTransfer ? event.dataTransfer.getData("text/plain") : "");
        const rect = btn.getBoundingClientRect();
        const placeAfter = event.clientY > rect.top + rect.height / 2;
        clearDragClasses();
        state.draggedId = null;
        moveRecipeRelative(draggedId, recipe.id, placeAfter);
      });

      btn.addEventListener("dragend", () => {
        state.draggedId = null;
        clearDragClasses();
      });
    }

    btn.addEventListener("click", () => {
      selectRecipe(recipe.id, true, true);
    });
    li.appendChild(btn);
    return li;
  }

  function renderSidebar() {
    const filtered = sortRecipesByOrder(filterRecipes(state.query));
    const isSearching = state.query.trim().length > 0;

    // All recipes list
    els.allRecipeList.innerHTML = "";
    for (const recipe of filtered) {
      els.allRecipeList.appendChild(createRecipeButton(recipe));
    }
    els.allCount.textContent = String(filtered.length);

    // Genre groups
    els.genreList.innerHTML = "";
    const genres = getOrderedGenres(filtered);
    els.genreCount.textContent = String(genres.length);

    for (const genre of genres) {
      const matching = filtered.filter((r) => r.genres.includes(genre));
      if (matching.length === 0) continue;

      const details = document.createElement("details");
      details.className = "genre-group";
      details.dataset.genre = genre;
      if (isSearching || state.openGenres.has(genre)) {
        details.open = true;
      }

      details.addEventListener("toggle", () => {
        if (isSearching) return;
        if (details.open) {
          state.openGenres.add(genre);
        } else {
          state.openGenres.delete(genre);
        }
      });

      const summary = document.createElement("summary");
      summary.className = "genre-summary";

      const labelSpan = document.createElement("span");
      labelSpan.textContent = genre;

      const countSpan = document.createElement("span");
      countSpan.className = "count-badge";
      countSpan.textContent = String(matching.length);

      summary.appendChild(labelSpan);
      summary.appendChild(countSpan);

      if (!isSearching) {
        summary.draggable = true;

        summary.addEventListener("dragstart", (event) => {
          event.stopPropagation();
          state.draggedGenre = genre;
          summary.classList.add("dragging");
          if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", genre);
          }
        });

        summary.addEventListener("dragover", (event) => {
          if (!state.draggedGenre || state.draggedGenre === genre) return;
          event.preventDefault();
          if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "move";
          }
          const rect = summary.getBoundingClientRect();
          const isBottom = event.clientY > rect.top + rect.height / 2;
          summary.classList.toggle("drag-over-top", !isBottom);
          summary.classList.toggle("drag-over-bottom", isBottom);
        });

        summary.addEventListener("dragleave", () => {
          summary.classList.remove("drag-over-top", "drag-over-bottom");
        });

        summary.addEventListener("drop", (event) => {
          if (!state.draggedGenre) return;
          event.preventDefault();
          const draggedGenre = state.draggedGenre;
          const rect = summary.getBoundingClientRect();
          const placeAfter = event.clientY > rect.top + rect.height / 2;
          clearDragClasses();
          state.draggedGenre = null;
          moveGenreRelative(draggedGenre, genre, placeAfter);
        });

        summary.addEventListener("dragend", () => {
          state.draggedGenre = null;
          clearDragClasses();
        });
      }

      const ul = document.createElement("ul");
      ul.className = "recipe-list";
      for (const recipe of matching) {
        ul.appendChild(createRecipeButton(recipe));
      }

      details.appendChild(summary);
      details.appendChild(ul);
      els.genreList.appendChild(details);
    }

    if (isSearching) {
      els.accordionAll.open = true;
      els.accordionGenres.open = true;
    }

    els.noResults.hidden = filtered.length > 0;
  }

  function updateActiveHighlight() {
    const buttons = els.sidebar.querySelectorAll(".recipe-link");
    for (const btn of buttons) {
      btn.classList.toggle("active", btn.dataset.recipeId === state.activeId);
    }
  }

  function renderHome() {
    const sorted = sortRecipesByOrder(state.recipes);
    const genres = getOrderedGenres(sorted);

    els.homeSummary.textContent = `全 ${sorted.length} 品・${genres.length} ジャンル`;

    els.homeGenres.innerHTML = "";
    for (const genre of genres) {
      const count = sorted.filter((r) => r.genres.includes(genre)).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "genre-tag";
      btn.textContent = `${genre} (${count})`;
      btn.addEventListener("click", () => {
        focusGenre(genre);
      });
      els.homeGenres.appendChild(btn);
    }

    els.homeRecipeList.innerHTML = "";
    for (const recipe of sorted) {
      const li = document.createElement("li");
      li.className = "home-recipe-item";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "home-recipe-btn";
      btn.addEventListener("click", () => {
        selectRecipe(recipe.id, true, true);
      });

      const nameSpan = document.createElement("span");
      nameSpan.className = "home-recipe-name";
      nameSpan.textContent = recipe.title;

      const genresSpan = document.createElement("span");
      genresSpan.className = "home-recipe-genres";
      for (const genre of recipe.genres) {
        const chip = document.createElement("span");
        chip.className = "home-recipe-genre-chip";
        chip.textContent = genre;
        genresSpan.appendChild(chip);
      }

      btn.appendChild(nameSpan);
      btn.appendChild(genresSpan);
      li.appendChild(btn);
      els.homeRecipeList.appendChild(li);
    }
  }

  function showHome(updateHash) {
    state.activeId = null;
    updateActiveHighlight();
    renderHome();

    els.recipeView.hidden = true;
    els.errorState.hidden = true;
    els.homeView.hidden = false;
    document.title = "Recipes - マイレシピ帳";

    if (updateHash && window.location.hash) {
      history.pushState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    }

    if (isMobile()) {
      closeDrawer();
    }

    els.content.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  function renderRecipe(recipe) {
    if (!recipe) {
      showHome(false);
      return;
    }

    els.homeView.hidden = true;
    els.errorState.hidden = true;
    els.recipeView.hidden = false;
    els.recipeTitle.textContent = recipe.title;
    document.title = `${recipe.title} - Recipes`;

    els.recipeGenres.innerHTML = "";
    for (const genre of recipe.genres) {
      const tag = document.createElement("button");
      tag.type = "button";
      tag.className = "genre-tag";
      tag.textContent = genre;
      tag.addEventListener("click", () => {
        focusGenre(genre);
      });
      els.recipeGenres.appendChild(tag);
    }

    els.recipeBody.innerHTML = recipe.html;
    els.content.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  function focusGenre(genre) {
    state.openGenres.add(genre);
    els.accordionGenres.open = true;
    renderSidebar();
    if (isMobile()) {
      openDrawer();
    }
    const target = els.genreList.querySelector(
      `details[data-genre="${CSS.escape(genre)}"]`
    );
    if (target) {
      target.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  function selectRecipe(id, updateHash, promote = false) {
    const recipe = state.recipes.find((r) => r.id === id);
    if (!recipe) return;

    state.activeId = recipe.id;
    if (promote) {
      moveRecipeToTop(recipe.id);
      renderSidebar();
    } else {
      updateActiveHighlight();
    }
    renderRecipe(recipe);

    if (updateHash) {
      const nextHash = `#${encodeURIComponent(recipe.id)}`;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    }

    if (isMobile()) {
      closeDrawer();
    }
  }

  function getIdFromHash() {
    const raw = window.location.hash.replace(/^#/, "");
    if (!raw || raw === "top") return null;
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  function handleHashChange() {
    const id = getIdFromHash();
    if (id && state.recipes.some((r) => r.id === id)) {
      selectRecipe(id, false);
    } else {
      showHome(false);
    }
  }

  function bindEvents() {
    els.menuOpenBtn.addEventListener("click", openDrawer);
    els.menuCloseBtn.addEventListener("click", closeDrawer);
    els.overlay.addEventListener("click", closeDrawer);

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && els.sidebar.classList.contains("open")) {
        closeDrawer();
      }
    });

    els.searchInput.addEventListener("input", () => {
      state.query = els.searchInput.value;
      els.searchClearBtn.hidden = state.query.length === 0;
      renderSidebar();
    });

    els.searchClearBtn.addEventListener("click", () => {
      els.searchInput.value = "";
      state.query = "";
      els.searchClearBtn.hidden = true;
      renderSidebar();
      els.searchInput.focus();
    });

    els.homeLink.addEventListener("click", (event) => {
      event.preventDefault();
      showHome(true);
    });

    els.mobileHomeLink.addEventListener("click", (event) => {
      event.preventDefault();
      showHome(true);
    });

    window.addEventListener("hashchange", handleHashChange);
  }

  async function init() {
    bindEvents();
    try {
      const response = await fetch("./recipes.json", { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      state.defaultGenres = Array.isArray(data.defaultGenres)
        ? data.defaultGenres
        : [];
      state.recipes = Array.isArray(data.recipes) ? data.recipes : [];
      state.recipeOrder = loadOrder();
      state.genreOrder = loadGenreOrder();
      syncOrderWithRecipes();

      renderSidebar();

      const hashId = getIdFromHash();
      const target = state.recipes.find((r) => r.id === hashId);

      if (target) {
        selectRecipe(target.id, false);
      } else {
        showHome(false);
      }
    } catch (error) {
      els.homeView.hidden = true;
      els.recipeView.hidden = true;
      els.errorState.hidden = false;
      els.errorState.textContent = "レシピデータの読み込みに失敗しました。";
      console.error("Failed to load recipes.json:", error);
    }
  }

  init();
})();
