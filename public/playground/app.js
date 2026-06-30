(() => {
  const STORAGE_KEY = "weblantern-playground-state";

  const translations = {
    fr: {
      skip: "Aller au contenu",
      playground: "Playground dev",
      navLabel: "Navigation du playground",
      toolbarLabel: "Options du playground",
      navHome: "Accueil",
      navStructure: "Structure",
      navComponents: "Composants",
      navForms: "Formulaires",
      navContent: "Contenu",
      navTypography: "Typo",
      navGuide: "Guide",
      darkMode: "Sombre",
      problemMode: "Problématique",
      language: "Langue",
      hubEyebrow: "Validation manuelle",
      hubTitle: "Micro-site de test WebLantern",
      hubIntro: "Ce terrain de jeu local remplace la page unique par des scénarios plus variés pour tester le focus, les contrastes, la structure de page, les noms accessibles, la typographie et les simulations visuelles.",
      startStructure: "Commencer par la structure",
      openGuide: "Ouvrir le guide",
      hubMapEyebrow: "Carte des scénarios",
      hubMapTitle: "Pages à inspecter",
      structureCardTitle: "Structure et navigation",
      structureCardText: "Titres, landmarks, régions, lien d'évitement, menus et changement de langue.",
      componentsCardTitle: "Composants interactifs",
      componentsCardText: "Dropdown, disclosure, accordions, alertes, toast, notification, dialogue et piège focus contrôlé.",
      formsCardTitle: "Formulaires et validation",
      formsCardText: "Fieldsets, labels, aides, erreurs, champs obligatoires et variantes problématiques.",
      contentCardTitle: "Contenu et données",
      contentCardText: "Tableau de données, tableau de layout, listes, images informatives, images décoratives et iframe.",
      typographyCardTitle: "Typographie et résilience",
      typographyCardText: "Contrastes, petits textes, justification, débordements, mots longs et cartes responsives.",
      guideCardTitle: "Guide discret",
      guideCardText: "Parcours d'observation pour découvrir les outils WebLantern sans polluer les pages cible.",
      openMenu: "Ouvrir le menu",
      closeMenu: "Fermer le menu",
      showToast: "Afficher une notification",
      openDialog: "Ouvrir le dialogue",
      closeDialog: "Fermer",
      submit: "Envoyer",
      validationOk: "Formulaire valide. Les erreurs accessibles ont été nettoyées.",
      validationBad: "Le formulaire a des erreurs, mais le retour est volontairement ambigu.",
      toastMessage: "Notification ajoutée au flux d'état.",
      trapNotice: "Mode problématique actif: cette zone peut boucler le focus.",
    },
    en: {
      skip: "Skip to content",
      playground: "Dev playground",
      navLabel: "Playground navigation",
      toolbarLabel: "Playground options",
      navHome: "Home",
      navStructure: "Structure",
      navComponents: "Components",
      navForms: "Forms",
      navContent: "Content",
      navTypography: "Type",
      navGuide: "Guide",
      darkMode: "Dark",
      problemMode: "Problematic",
      language: "Language",
      hubEyebrow: "Manual validation",
      hubTitle: "WebLantern test microsite",
      hubIntro: "This local playground replaces the single page with broader scenarios for focus, contrast, page structure, accessible names, typography, and visual simulations.",
      startStructure: "Start with structure",
      openGuide: "Open the guide",
      hubMapEyebrow: "Scenario map",
      hubMapTitle: "Pages to inspect",
      structureCardTitle: "Structure and navigation",
      structureCardText: "Headings, landmarks, regions, skip link, menus, and language changes.",
      componentsCardTitle: "Interactive components",
      componentsCardText: "Dropdown, disclosure, accordions, alerts, toast, notification, dialog, and controlled focus trap.",
      formsCardTitle: "Forms and validation",
      formsCardText: "Fieldsets, labels, help text, errors, required fields, and problematic variants.",
      contentCardTitle: "Content and data",
      contentCardText: "Data table, layout table, lists, informative images, decorative images, and iframe.",
      typographyCardTitle: "Typography and resilience",
      typographyCardText: "Contrast, small text, justification, overflow, long words, and responsive cards.",
      guideCardTitle: "Quiet guide",
      guideCardText: "Observation path for discovering WebLantern tools without cluttering the target pages.",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      showToast: "Show notification",
      openDialog: "Open dialog",
      closeDialog: "Close",
      submit: "Submit",
      validationOk: "Form is valid. Accessible errors have been cleared.",
      validationBad: "The form has errors, but the feedback is deliberately ambiguous.",
      toastMessage: "Notification added to the status stream.",
      trapNotice: "Problem mode is active: this zone can loop focus.",
    },
  };

  const defaultState = {
    theme: "light",
    quality: "ok",
    lang: "fr",
  };

  function readState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        theme: parsed.theme === "dark" ? "dark" : defaultState.theme,
        quality: parsed.quality === "bad" ? "bad" : defaultState.quality,
        lang: parsed.lang === "en" ? "en" : defaultState.lang,
      };
    }
    catch {
      return { ...defaultState };
    }
  }

  let state = readState();

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function translate() {
    const dict = translations[state.lang] || translations.fr;

    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      if (key && dict[key]) node.textContent = dict[key];
    });

    document.querySelectorAll("[data-i18n-aria-label]").forEach((node) => {
      const key = node.getAttribute("data-i18n-aria-label");
      if (key && dict[key]) node.setAttribute("aria-label", dict[key]);
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
      const key = node.getAttribute("data-i18n-placeholder");
      if (key && dict[key]) node.setAttribute("placeholder", dict[key]);
    });
  }

  function applyState() {
    document.documentElement.lang = state.lang;
    document.documentElement.dataset.lang = state.lang;
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.dataset.quality = state.quality;

    const themeToggle = document.getElementById("theme-toggle");
    const qualityToggle = document.getElementById("quality-toggle");
    const languageSelect = document.getElementById("language-select");

    if (themeToggle) themeToggle.checked = state.theme === "dark";
    if (qualityToggle) qualityToggle.checked = state.quality === "bad";
    if (languageSelect) languageSelect.value = state.lang;

    translate();
    document.dispatchEvent(new CustomEvent("playground-state-change", { detail: state }));
  }

  function setExpanded(button, expanded) {
    button.setAttribute("aria-expanded", String(expanded));
    const targetId = button.getAttribute("aria-controls");
    const target = targetId ? document.getElementById(targetId) : null;
    if (target) target.hidden = !expanded;
  }

  function setupChrome() {
    document.querySelectorAll("[data-nav-page]").forEach((link) => {
      if (link.getAttribute("data-nav-page") === document.body.dataset.page) {
        link.setAttribute("aria-current", "page");
      }
    });

    document.getElementById("theme-toggle")?.addEventListener("change", (event) => {
      state.theme = event.currentTarget.checked ? "dark" : "light";
      saveState();
      applyState();
    });

    document.getElementById("quality-toggle")?.addEventListener("change", (event) => {
      state.quality = event.currentTarget.checked ? "bad" : "ok";
      saveState();
      applyState();
    });

    document.getElementById("language-select")?.addEventListener("change", (event) => {
      state.lang = event.currentTarget.value === "en" ? "en" : "fr";
      saveState();
      applyState();
    });
  }

  function setupDropdowns() {
    document.querySelectorAll("[data-dropdown-toggle]").forEach((button) => {
      setExpanded(button, false);
      button.addEventListener("click", () => {
        const expanded = button.getAttribute("aria-expanded") === "true";
        setExpanded(button, !expanded);
      });
    });

    document.addEventListener("click", (event) => {
      document.querySelectorAll("[data-dropdown-toggle]").forEach((button) => {
        const targetId = button.getAttribute("aria-controls");
        const target = targetId ? document.getElementById(targetId) : null;
        if (!target || target.hidden) return;
        if (button.contains(event.target) || target.contains(event.target)) return;
        setExpanded(button, false);
      });
    });
  }

  function setupAccordions() {
    document.querySelectorAll("[data-accordion-trigger]").forEach((button) => {
      setExpanded(button, button.getAttribute("aria-expanded") === "true");
      button.addEventListener("click", () => {
        const expanded = button.getAttribute("aria-expanded") === "true";
        setExpanded(button, !expanded);
      });
    });
  }

  function setupToasts() {
    const trigger = document.querySelector("[data-show-toast]");
    const toast = document.getElementById("demo-toast");
    if (!trigger || !toast) return;

    trigger.addEventListener("click", () => {
      const dict = translations[state.lang] || translations.fr;
      toast.querySelector("[data-toast-message]").textContent = dict.toastMessage;
      toast.hidden = false;
      clearTimeout(toast.dismissTimer);
      toast.dismissTimer = setTimeout(() => {
        toast.hidden = true;
      }, 4200);
    });
  }

  function setupDialogs() {
    const dialog = document.getElementById("demo-dialog");
    const open = document.querySelector("[data-open-dialog]");
    const close = document.querySelector("[data-close-dialog]");
    if (!dialog || !open || !close) return;

    open.addEventListener("click", () => {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    });

    close.addEventListener("click", () => {
      dialog.close();
    });
  }

  function setupForms() {
    document.querySelectorAll("[data-demo-form]").forEach((form) => {
      const status = form.querySelector("[data-form-status]");

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const dict = translations[state.lang] || translations.fr;
        const badMode = state.quality === "bad";
        let hasErrors = false;

        form.querySelectorAll("[data-required-field]").forEach((field) => {
          const errorId = field.getAttribute("aria-describedby")?.split(" ").find((id) => id.endsWith("-error"));
          const error = errorId ? document.getElementById(errorId) : null;
          const empty = !field.value.trim();
          hasErrors = hasErrors || empty;

          if (!badMode) {
            field.setAttribute("aria-invalid", String(empty));
            if (error) error.hidden = !empty;
          }
          else {
            field.removeAttribute("aria-invalid");
            if (error) error.hidden = true;
          }
        });

        if (status) {
          status.textContent = badMode && hasErrors ? dict.validationBad : dict.validationOk;
          status.classList.toggle("error", badMode && hasErrors);
        }
      });
    });
  }

  function setupFocusTrap() {
    const trap = document.querySelector("[data-focus-trap]");
    if (!trap) return;

    trap.addEventListener("keydown", (event) => {
      if (state.quality !== "bad" || event.key !== "Tab") return;
      const focusables = Array.from(trap.querySelectorAll("button, input, a[href], select, textarea")).filter((node) => !node.disabled);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;

      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    });
  }

  setupChrome();
  setupDropdowns();
  setupAccordions();
  setupToasts();
  setupDialogs();
  setupForms();
  setupFocusTrap();
  applyState();
})();
