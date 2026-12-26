(() => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const STORAGE_KEYS = {
    token: 'chaibikki_token',
    user: 'chaibikki_user',
    bag: 'chaibikki_bag',
    localOrders: 'chaibikki_local_orders',
  };

  const PROMO_CODES = {
    CHAI10: { discountRate: 0.10, label: '10% off your order', minSubtotal: 0 },
    WINTER15: { discountRate: 0.15, label: '15% off Winter Collection', minSubtotal: 0 },
    COZY20: { discountRate: 0.20, label: '20% off Cozy Bundles ($30+)', minSubtotal: 30 },
  };

  const FALLBACK_OFFERS = [
    {
      code: 'WINTER15',
      badge: 'Winter Exclusive',
      title: '15% Off Spiced Chai & Pairings',
      description: 'Warm up the season with 15% off any chai blend or dunking biscuit pairing.',
      minOrder: 'No minimum',
    },
    {
      code: 'COZY20',
      badge: 'Bundle Saver',
      title: '20% Off Fireside Orders $30+',
      description: 'Stock your winter tea shelf or send a gift box and save an extra 20%.',
      minOrder: 'Orders $30+',
    },
    {
      code: 'CHAI10',
      badge: 'Welcome Offer',
      title: '10% Off Your First Brew',
      description: 'New to ChaiBikki? Enjoy 10% off your very first online order anytime.',
      minOrder: 'No minimum',
    },
  ];

  const FALLBACK_PACKAGES = [
    {
      id: 'fireside-duo',
      badge: 'Most Cozy',
      name: 'Fireside Duo Pack',
      price: 29,
      compareAt: 36,
      savings: 'Save $7',
      image: 'images/fiery-ginger-jaggery.jpg',
      description: 'Built for cold evenings by the window — bold ginger heat meets sweet jaggery crunch.',
      includes: [
        'Malabar Ginger & Pepper Chai (300g)',
        'Royal Cardamom Masala Chai (250g)',
        'Jaggery & Toasted Oat Biscuit Tin',
        'Fireside Brewing Guide Card',
      ],
    },
    {
      id: 'snow-day-comfort',
      badge: 'Winter Bestseller',
      name: 'Snow Day Comfort Bundle',
      price: 42,
      compareAt: 53,
      savings: 'Save $11',
      image: 'images/royal-cardamom-marie.jpg',
      description: 'All three signature ChaiBikki pairings in one warm parcel — made for sharing.',
      includes: [
        'Royal Cardamom & Butter Marie',
        'Fiery Ginger & Jaggery Oat',
        'Original Masala & Classic Marie',
        'Complimentary Insulated Sleeve',
      ],
    },
    {
      id: 'winter-host-trunk',
      badge: 'Limited Edition',
      name: 'Winter Host Gift Trunk',
      price: 58,
      compareAt: 74,
      savings: 'Save $16',
      image: 'images/evening-ritual-gift-box.jpg',
      description: 'Our keepsake forest-green gift box elevated with saffron shortbread and brass scoop.',
      includes: [
        'Evening Ritual Gift Box (2 tins + 3 sleeves)',
        'Pistachio & Saffron Shortbread Tin',
        'Brushed Brass Chai Measuring Spoon',
        'Handwritten Winter Note Card',
      ],
    },
  ];

  function startStore() {
    // State
    let authToken = localStorage.getItem(STORAGE_KEYS.token) || null;
    let currentUser = null;
    try {
      currentUser = JSON.parse(localStorage.getItem(STORAGE_KEYS.user) || 'null');
    } catch {
      currentUser = null;
    }

    let bag = [{ name: 'Royal Cardamom & Butter Marie', price: 18, qty: 1 }];
    try {
      const savedBag = JSON.parse(localStorage.getItem(STORAGE_KEYS.bag) || 'null');
      if (Array.isArray(savedBag) && savedBag.length > 0) bag = savedBag;
    } catch {
      // keep default
    }

    let checkoutFulfill = 'delivery';
    let appliedPromo = null;

    // Helpers
    function saveBag() {
      try {
        localStorage.setItem(STORAGE_KEYS.bag, JSON.stringify(bag));
      } catch {
        // ignore quota errors
      }
    }

    function saveSession(token, user) {
      authToken = token;
      currentUser = user;
      if (token && user) {
        localStorage.setItem(STORAGE_KEYS.token, token);
        localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEYS.token);
        localStorage.removeItem(STORAGE_KEYS.user);
      }
      updateAuthUI();
    }

    function getLocalOrders() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.localOrders) || '[]');
      } catch {
        return [];
      }
    }

    function saveLocalOrder(order) {
      const existing = getLocalOrders();
      existing.unshift(order);
      localStorage.setItem(STORAGE_KEYS.localOrders, JSON.stringify(existing.slice(0, 25)));
    }

    async function apiFetch(url, options = {}) {
      const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(url, Object.assign({}, options, { headers }));
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Request failed (${res.status})`);
        err.status = res.status;
        throw err;
      }
      return data;
    }

    // Toast notification
    const toastContainer = document.getElementById('toast-container');
    function showToast(message, icon = 'check_circle') {
      if (!toastContainer) return;
      const el = document.createElement('div');
      el.className = 'toast';
      el.innerHTML = `<span class="material-symbols-outlined text-[#d9944c] text-[18px]" aria-hidden="true">${icon}</span><span>${message}</span>`;
      toastContainer.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(8px)';
        el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
        setTimeout(() => el.remove(), 260);
      }, 3200);
    }

    // Ambient snowfall inside winter banner
    const snowLayer = document.getElementById('snow-layer');
    if (snowLayer && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let i = 0; i < 22; i++) {
        const flake = document.createElement('span');
        flake.className = 'snowflake';
        const size = 2 + Math.random() * 4;
        flake.style.width = `${size.toFixed(1)}px`;
        flake.style.height = `${size.toFixed(1)}px`;
        flake.style.left = `${(Math.random() * 100).toFixed(1)}%`;
        flake.style.animationDuration = `${(9 + Math.random() * 10).toFixed(1)}s`;
        flake.style.animationDelay = `${(Math.random() * -12).toFixed(1)}s`;
        snowLayer.appendChild(flake);
      }
    }

    // Transparent header + active nav highlight
    const siteHeader = document.getElementById('site-header');
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileNav = document.getElementById('mobile-nav');
    const navLinks = Array.from(document.querySelectorAll('.nav-link'));
    const sectionIds = ['winter-offers', 'flavors', 'gifts', 'story', 'cafes', 'checkout'];

    function updateHeaderAppearance() {
      if (!siteHeader) return;
      const storefront = document.querySelector('.storefront-root');
      const threshold = storefront ? storefront.offsetTop - 80 : 120;
      siteHeader.classList.toggle('is-scrolled', window.scrollY >= threshold);

      let currentId = '';
      const scrollPos = window.scrollY + 150;
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollPos) currentId = id;
      }
      navLinks.forEach((link) => {
        const href = link.getAttribute('href') || '';
        link.classList.toggle('is-active', Boolean(currentId && href === `#${currentId}`));
      });
    }

    window.addEventListener('scroll', updateHeaderAppearance, { passive: true });
    window.addEventListener('resize', updateHeaderAppearance, { passive: true });
    updateHeaderAppearance();

    if (mobileMenuBtn && mobileNav) {
      mobileMenuBtn.addEventListener('click', () => {
        const isHidden = mobileNav.hasAttribute('hidden');
        if (isHidden) {
          mobileNav.removeAttribute('hidden');
          mobileMenuBtn.setAttribute('aria-expanded', 'true');
        } else {
          mobileNav.setAttribute('hidden', '');
          mobileMenuBtn.setAttribute('aria-expanded', 'false');
        }
      });

      document.querySelectorAll('.mobile-nav-link').forEach((link) => {
        link.addEventListener('click', () => {
          mobileNav.setAttribute('hidden', '');
          mobileMenuBtn.setAttribute('aria-expanded', 'false');
        });
      });
    }

    // Auth Modal & Account Menu
    const authModal = document.getElementById('auth-modal');
    const openAuthBtn = document.getElementById('open-auth-btn');
    const closeAuthBtn = document.getElementById('close-auth-btn');
    const accountMenu = document.getElementById('account-menu');
    const accountToggleBtn = document.getElementById('account-toggle-btn');
    const accountDropdown = document.getElementById('account-dropdown');
    const accountNameLabel = document.getElementById('account-name-label');
    const accountEmailSub = document.getElementById('account-email-sub');
    const logoutBtn = document.getElementById('logout-btn');
    const mobileAuthBtn = document.getElementById('mobile-auth-btn');
    const mobileOrdersBtn = document.getElementById('mobile-orders-btn');

    const authTabLogin = document.getElementById('auth-tab-login');
    const authTabRegister = document.getElementById('auth-tab-register');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const authError = document.getElementById('auth-error');
    const demoFillBtn = document.getElementById('demo-fill-btn');

    function updateAuthUI() {
      const checkoutEmail = document.getElementById('checkout-email');
      const checkoutName = document.getElementById('checkout-name');

      if (currentUser) {
        if (openAuthBtn) openAuthBtn.setAttribute('hidden', '');
        if (accountMenu) accountMenu.removeAttribute('hidden');
        const firstName = (currentUser.name || 'Guest').split(' ')[0];
        if (accountNameLabel) accountNameLabel.textContent = firstName;
        if (accountEmailSub) accountEmailSub.textContent = currentUser.email;
        if (mobileAuthBtn) mobileAuthBtn.textContent = `Account (${firstName})`;
        if (checkoutEmail && !checkoutEmail.value) checkoutEmail.value = currentUser.email;
        if (checkoutName && !checkoutName.value) checkoutName.value = currentUser.name;
      } else {
        if (openAuthBtn) openAuthBtn.removeAttribute('hidden');
        if (accountMenu) accountMenu.setAttribute('hidden', '');
        if (accountDropdown) accountDropdown.setAttribute('hidden', '');
        if (mobileAuthBtn) mobileAuthBtn.textContent = 'Sign In / Create Account';
      }
    }

    function openAuthModal(mode = 'login') {
      if (!authModal) return;
      switchAuthTab(mode);
      if (authError) authError.setAttribute('hidden', '');
      authModal.removeAttribute('hidden');
    }

    function closeAuthModal() {
      if (authModal) authModal.setAttribute('hidden', '');
    }

    function switchAuthTab(mode) {
      const isLogin = mode === 'login';
      if (authTabLogin) {
        authTabLogin.className = isLogin
          ? 'flex-1 py-2.5 text-sm font-bold rounded-md bg-light-primary text-light-on-primary transition-colors'
          : 'flex-1 py-2.5 text-sm font-bold rounded-md text-light-on-surface-variant hover:bg-light-surface-container transition-colors';
      }
      if (authTabRegister) {
        authTabRegister.className = !isLogin
          ? 'flex-1 py-2.5 text-sm font-bold rounded-md bg-light-primary text-light-on-primary transition-colors'
          : 'flex-1 py-2.5 text-sm font-bold rounded-md text-light-on-surface-variant hover:bg-light-surface-container transition-colors';
      }
      if (loginForm) loginForm.toggleAttribute('hidden', !isLogin);
      if (registerForm) registerForm.toggleAttribute('hidden', isLogin);
      if (authError) authError.setAttribute('hidden', '');
    }

    if (openAuthBtn) openAuthBtn.addEventListener('click', () => openAuthModal('login'));
    if (closeAuthBtn) closeAuthBtn.addEventListener('click', closeAuthModal);
    if (authModal) {
      authModal.addEventListener('click', (e) => {
        if (e.target === authModal) closeAuthModal();
      });
    }
    if (authTabLogin) authTabLogin.addEventListener('click', () => switchAuthTab('login'));
    if (authTabRegister) authTabRegister.addEventListener('click', () => switchAuthTab('register'));

    if (demoFillBtn) {
      demoFillBtn.addEventListener('click', () => {
        const emailEl = document.getElementById('login-email');
        const passEl = document.getElementById('login-password');
        if (emailEl) emailEl.value = 'demo@chaibikki.com';
        if (passEl) passEl.value = 'chai123';
        showToast('Demo credentials filled — click Sign In!', 'person');
      });
    }

    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (authError) authError.setAttribute('hidden', '');
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        try {
          const data = await apiFetch('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          });
          saveSession(data.token, data.user);
          closeAuthModal();
          showToast(`Welcome back, ${data.user.name.split(' ')[0]}!`, 'waving_hand');
        } catch (err) {
          if (authError) {
            authError.textContent = err.message || 'Could not sign in.';
            authError.removeAttribute('hidden');
          }
        }
      });
    }

    if (registerForm) {
      registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (authError) authError.setAttribute('hidden', '');
        const name = document.getElementById('register-name').value.trim();
        const email = document.getElementById('register-email').value.trim();
        const password = document.getElementById('register-password').value;
        try {
          const data = await apiFetch('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ name, email, password }),
          });
          saveSession(data.token, data.user);
          closeAuthModal();
          showToast(`Account created — welcome, ${data.user.name.split(' ')[0]}!`, 'celebration');
        } catch (err) {
          if (authError) {
            authError.textContent = err.message || 'Could not create account.';
            authError.removeAttribute('hidden');
          }
        }
      });
    }

    if (accountToggleBtn && accountDropdown) {
      accountToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        accountDropdown.toggleAttribute('hidden');
      });
      document.addEventListener('click', () => {
        accountDropdown.setAttribute('hidden', '');
      });
      accountDropdown.addEventListener('click', (e) => e.stopPropagation());
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        try {
          await apiFetch('/api/auth/logout', { method: 'POST' });
        } catch {
          // ignore network errors during logout
        }
        saveSession(null, null);
        showToast('Signed out safely.', 'logout');
      });
    }

    if (mobileAuthBtn) {
      mobileAuthBtn.addEventListener('click', () => {
        if (mobileNav) mobileNav.setAttribute('hidden', '');
        if (currentUser) openOrdersModal();
        else openAuthModal('login');
      });
    }

    if (mobileOrdersBtn) {
      mobileOrdersBtn.addEventListener('click', () => {
        if (mobileNav) mobileNav.setAttribute('hidden', '');
        openOrdersModal();
      });
    }

    // Order History Modal
    const ordersModal = document.getElementById('orders-modal');
    const closeOrdersBtn = document.getElementById('close-orders-btn');
    const openOrdersBtn = document.getElementById('open-orders-btn');
    const ordersListEl = document.getElementById('orders-list');
    const confirmOrdersBtn = document.getElementById('confirm-orders-btn');

    function formatDate(iso) {
      try {
        return new Date(iso).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
      } catch {
        return iso;
      }
    }

    async function loadOrders() {
      if (!ordersListEl) return;
      if (!currentUser || !authToken) {
        ordersListEl.innerHTML = `
          <div class="p-6 text-center rounded-lg border border-light-outline-variant bg-light-surface-container-low">
            <span class="material-symbols-outlined text-[36px] text-light-secondary mb-2" aria-hidden="true">receipt_long</span>
            <p class="font-title text-title-md text-light-on-surface mb-1">Sign in to see your past orders</p>
            <p class="font-body text-body-md text-light-on-surface-variant mb-4">Track deliveries, reorder your winter favorites, or cancel active orders.</p>
            <button type="button" id="orders-signin-cta" class="inline-flex items-center justify-center px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors">Sign In / Try Demo</button>
          </div>
        `;
        const cta = document.getElementById('orders-signin-cta');
        if (cta) {
          cta.addEventListener('click', () => {
            closeOrdersModal();
            openAuthModal('login');
          });
        }
        return;
      }

      ordersListEl.innerHTML = '<p class="text-sm text-light-on-surface-variant py-6 text-center">Loading your order history...</p>';

      let orders = [];
      try {
        const data = await apiFetch('/api/orders');
        orders = data.orders || [];
      } catch (err) {
        if (err.status === 401) {
          saveSession(null, null);
          loadOrders();
          return;
        }
        orders = getLocalOrders();
      }

      if (orders.length === 0) {
        ordersListEl.innerHTML = `
          <div class="p-6 text-center rounded-lg border border-light-outline-variant bg-light-surface-container-low">
            <p class="font-title text-title-md text-light-on-surface mb-1">No orders yet</p>
            <p class="font-body text-body-md text-light-on-surface-variant">Once you place a ChaiBikki order, it will appear right here.</p>
          </div>
        `;
        return;
      }

      ordersListEl.innerHTML = orders.map((order) => {
        const statusKey = (order.status || 'Confirmed').toLowerCase();
        const badgeClass = statusKey === 'delivered'
          ? 'status-delivered'
          : statusKey === 'cancelled'
            ? 'status-cancelled'
            : 'status-confirmed';
        const itemsHtml = (order.items || [])
          .map((i) => `<li class="flex justify-between text-sm text-light-on-surface-variant"><span>${i.qty}× ${i.name}</span><span class="font-mono tabular-nums">$${(Number(i.price) * Number(i.qty)).toFixed(2)}</span></li>`)
          .join('');
        const canCancel = statusKey !== 'delivered' && statusKey !== 'cancelled';

        return `
          <article class="p-4 sm:p-5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest flex flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
              <div>
                <span class="font-mono font-semibold text-sm text-light-on-surface">#${order.id}</span>
                <span class="text-xs text-light-on-surface-variant ml-2">${formatDate(order.createdAt)}</span>
              </div>
              <span class="status-badge ${badgeClass}">${order.status}</span>
            </div>
            <ul class="flex flex-col gap-1">${itemsHtml}</ul>
            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant text-sm">
              <div class="text-light-on-surface-variant">
                <span class="capitalize">${order.fulfillment}</span> · ${order.destination || ''}
                ${order.promoCode ? `<span class="ml-1 font-mono text-xs text-light-secondary">(${order.promoCode})</span>` : ''}
              </div>
              <span class="font-mono font-semibold text-light-secondary tabular-nums">$${Number(order.total).toFixed(2)}</span>
            </div>
            <div class="flex flex-wrap gap-2 pt-1">
              <button type="button" data-reorder-id="${order.id}" class="reorder-btn px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold uppercase tracking-wider hover:bg-light-primary-container transition-colors">Reorder</button>
              ${canCancel ? `<button type="button" data-cancel-id="${order.id}" class="cancel-order-btn px-3.5 py-2 rounded border border-light-outline-variant text-xs font-bold uppercase tracking-wider text-error hover:bg-[#f7e4e2] transition-colors">Cancel Order</button>` : ''}
            </div>
          </article>
        `;
      }).join('');

      ordersListEl.querySelectorAll('.reorder-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const order = orders.find((o) => o.id === btn.dataset.reorderId);
          if (!order) return;
          order.items.forEach((item) => addItemToBag(item.name, item.price, item.qty));
          closeOrdersModal();
          openBagDrawer();
          showToast(`Added ${order.items.length} item(s) from #${order.id} to your bag.`, 'shopping_bag');
        });
      });

      ordersListEl.querySelectorAll('.cancel-order-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.cancelId;
          try {
            await apiFetch(`/api/orders/${id}/cancel`, { method: 'PATCH' });
            showToast(`Order #${id} cancelled.`, 'cancel');
            loadOrders();
          } catch (err) {
            showToast(err.message || 'Could not cancel order.', 'error');
          }
        });
      });
    }

    function openOrdersModal() {
      if (accountDropdown) accountDropdown.setAttribute('hidden', '');
      if (!ordersModal) return;
      ordersModal.removeAttribute('hidden');
      loadOrders();
    }

    function closeOrdersModal() {
      if (ordersModal) ordersModal.setAttribute('hidden', '');
    }

    if (openOrdersBtn) openOrdersBtn.addEventListener('click', openOrdersModal);
    if (confirmOrdersBtn) confirmOrdersBtn.addEventListener('click', openOrdersModal);
    if (closeOrdersBtn) closeOrdersBtn.addEventListener('click', closeOrdersModal);
    if (ordersModal) {
      ordersModal.addEventListener('click', (e) => {
        if (e.target === ordersModal) closeOrdersModal();
      });
    }

    // Seasonal Offers & Winter Packages
    const offersGrid = document.getElementById('seasonal-offers-grid');
    const packagesGrid = document.getElementById('winter-packages-grid');

    function renderSeasonalSection(offers, packages) {
      if (offersGrid) {
        offersGrid.innerHTML = offers.map((offer) => `
          <div class="rounded-lg border border-[#d9944c]/35 bg-[#2a1b12]/80 backdrop-blur-sm p-5 flex flex-col justify-between gap-4">
            <div class="flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold uppercase tracking-widest text-[#d9944c]">${offer.badge}</span>
                <span class="text-[11px] text-[#f7ead9]/65">${offer.minOrder}</span>
              </div>
              <h3 class="font-display text-2xl text-[#f7ead9] leading-tight">${offer.title}</h3>
              <p class="text-sm text-[#f7ead9]/75 leading-relaxed">${offer.description}</p>
            </div>
            <div class="flex items-center justify-between gap-2 pt-3 border-t border-[#f7ead9]/10">
              <span class="font-mono text-sm font-semibold tracking-wider text-[#f7ead9] bg-[#160e09] px-3 py-1.5 rounded border border-[#d9944c]/40">${offer.code}</span>
              <button type="button" data-apply-offer="${offer.code}" class="apply-offer-btn px-4 py-2 rounded bg-[#c87d32] hover:bg-[#d9944c] text-[#1a110c] text-xs font-bold uppercase tracking-wider transition-colors">Apply Code</button>
            </div>
          </div>
        `).join('');

        offersGrid.querySelectorAll('.apply-offer-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const code = btn.dataset.applyOffer;
            applyPromoCode(code, true);
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(code).catch(() => {});
            }
          });
        });
      }

      if (packagesGrid) {
        packagesGrid.innerHTML = packages.map((pkg) => `
          <article class="h-full flex flex-col justify-between rounded-lg overflow-hidden bg-light-surface-container-lowest border border-[#decab3] shadow-sm hover:shadow-md transition-shadow">
            <div>
              <div class="relative aspect-[4/3] overflow-hidden bg-light-surface-container-low">
                <img src="${pkg.image}" alt="${pkg.name}" class="w-full h-full object-cover" />
                <span class="absolute top-3 left-3 bg-[#1e140e]/85 text-[#f7ead9] text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">${pkg.badge}</span>
                <span class="absolute top-3 right-3 bg-[#c87d32] text-[#fffcf7] text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">${pkg.savings}</span>
              </div>
              <div class="p-5 flex flex-col gap-3">
                <div class="flex items-baseline justify-between gap-2">
                  <h3 class="font-title text-title-lg text-light-on-surface">${pkg.name}</h3>
                  <div class="flex items-baseline gap-1.5 shrink-0">
                    <span class="font-mono text-xs line-through text-light-on-surface-variant">$${pkg.compareAt}</span>
                    <span class="font-mono text-base font-bold text-light-secondary tabular-nums">$${pkg.price}</span>
                  </div>
                </div>
                <p class="font-body text-sm text-light-on-surface-variant">${pkg.description}</p>
                <ul class="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant/60">
                  ${pkg.includes.map((inc) => `<li class="flex items-start gap-2 text-xs text-light-on-surface-variant"><span class="material-symbols-outlined text-[15px] text-light-primary mt-[1px]" aria-hidden="true">check</span><span>${inc}</span></li>`).join('')}
                </ul>
              </div>
            </div>
            <div class="px-5 pb-5">
              <button type="button" data-add-item="${pkg.name}" data-add-price="${pkg.price}" class="add-to-bag-btn w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">add_shopping_cart</span>
                <span class="font-label text-label-lg">Add Package — $${pkg.price}</span>
              </button>
            </div>
          </article>
        `).join('');

        bindAddToBagButtons(packagesGrid);
      }
    }

    async function loadSeasonalData() {
      try {
        const data = await apiFetch('/api/offers');
        renderSeasonalSection(data.offers || FALLBACK_OFFERS, data.packages || FALLBACK_PACKAGES);
      } catch {
        renderSeasonalSection(FALLBACK_OFFERS, FALLBACK_PACKAGES);
      }
    }

    // Catalog category tabs
    const catalogTabs = document.querySelectorAll('.catalog-tab');
    const panels = [
      document.getElementById('panel-pairings'),
      document.getElementById('panel-chai'),
      document.getElementById('panel-biscuits'),
    ];
    catalogTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const targetId = tab.getAttribute('aria-controls');
        catalogTabs.forEach((t) => {
          const selected = t === tab;
          t.setAttribute('aria-selected', selected ? 'true' : 'false');
          t.tabIndex = selected ? 0 : -1;
          t.className = selected
            ? 'catalog-tab px-gutter-md py-gutter-sm min-h-[44px] rounded bg-light-primary text-light-on-primary transition-colors duration-state-change ease-state-change'
            : 'catalog-tab px-gutter-md py-gutter-sm min-h-[44px] rounded bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container transition-colors duration-state-change ease-state-change';
        });
        panels.forEach((panel) => {
          if (!panel) return;
          if (panel.id === targetId) panel.removeAttribute('hidden');
          else panel.setAttribute('hidden', '');
        });
      });
    });

    // City filter for cafés
    const cityBtns = document.querySelectorAll('.city-filter-btn');
    const cafeCards = document.querySelectorAll('.cafe-card');
    cityBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const city = btn.dataset.cityFilter;
        cityBtns.forEach((b) => {
          const active = b === btn;
          b.className = active
            ? 'city-filter-btn px-gutter-md py-gutter-xs min-h-[40px] rounded bg-light-primary text-light-on-primary font-label text-label-lg'
            : 'city-filter-btn px-gutter-md py-gutter-xs min-h-[40px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-lg';
        });
        cafeCards.forEach((card) => {
          if (city === 'all' || card.dataset.city === city) card.removeAttribute('hidden');
          else card.setAttribute('hidden', '');
        });
      });
    });

    // Unified Bag + Checkout
    const bagDrawer = document.getElementById('bag-drawer');
    const openBagBtn = document.getElementById('open-bag-btn');
    const closeBagBtn = document.getElementById('close-bag-btn');
    const bagCountLabel = document.getElementById('bag-count-label');
    const bagItemsEl = document.getElementById('bag-items');
    const bagSubtotalEl = document.getElementById('bag-subtotal');
    const checkoutBtn = document.getElementById('checkout-btn');
    const checkoutStatus = document.getElementById('checkout-status');

    const summaryItemsEl = document.getElementById('summary-items');
    const summaryCountEl = document.getElementById('summary-item-count');
    const subtotalEl = document.getElementById('summary-subtotal');
    const discountRowEl = document.getElementById('discount-row');
    const discountLabelEl = document.getElementById('discount-label');
    const discountEl = document.getElementById('summary-discount');
    const shippingEl = document.getElementById('summary-shipping');
    const taxEl = document.getElementById('summary-tax');
    const totalEl = document.getElementById('summary-total');
    const payBtnLabelEl = document.getElementById('pay-btn-label');

    const promoInput = document.getElementById('promo-input');
    const applyPromoBtn = document.getElementById('apply-promo-btn');
    const promoStatus = document.getElementById('promo-status');

    function computeTotals() {
      const subtotal = bag.reduce((s, item) => s + Number(item.price) * Number(item.qty), 0);
      let discount = 0;
      if (appliedPromo && PROMO_CODES[appliedPromo] && subtotal >= PROMO_CODES[appliedPromo].minSubtotal) {
        discount = subtotal * PROMO_CODES[appliedPromo].discountRate;
      }
      const discountedSubtotal = subtotal - discount;
      let shipping = 0;
      if (checkoutFulfill === 'delivery' && discountedSubtotal < 35 && discountedSubtotal > 0) shipping = 4.5;
      if (checkoutFulfill === 'shipping' && discountedSubtotal < 35 && discountedSubtotal > 0) shipping = 6.0;
      const tax = discountedSubtotal * 0.08;
      const total = discountedSubtotal + shipping + tax;
      return { subtotal, discount, shipping, tax, total };
    }

    function renderBag() {
      const totalQty = bag.reduce((sum, item) => sum + Number(item.qty), 0);
      const { subtotal, discount, shipping, tax, total } = computeTotals();
      if (bagCountLabel) bagCountLabel.textContent = `Bag (${totalQty})`;
      if (bagSubtotalEl) bagSubtotalEl.textContent = `$${subtotal.toFixed(2)}`;
      if (summaryCountEl) summaryCountEl.textContent = `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;
      if (subtotalEl) subtotalEl.textContent = `$${subtotal.toFixed(2)}`;
      if (discountRowEl && discountEl) {
        if (appliedPromo && discount > 0) {
          discountRowEl.removeAttribute('hidden');
          if (discountLabelEl) discountLabelEl.textContent = `Discount (${appliedPromo})`;
          discountEl.textContent = `-$${discount.toFixed(2)}`;
        } else {
          discountRowEl.setAttribute('hidden', '');
        }
      }
      if (shippingEl) shippingEl.textContent = shipping === 0 ? 'Free' : `$${shipping.toFixed(2)}`;
      if (taxEl) taxEl.textContent = `$${tax.toFixed(2)}`;
      if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
      if (payBtnLabelEl) payBtnLabelEl.textContent = `Pay $${total.toFixed(2)}`;

      saveBag();

      if (bag.length === 0) {
        const emptyHtml = '<p class="font-body text-body-md text-light-on-surface-variant">Your bag is empty. Add a chai &amp; biscuit pairing or winter bundle to get started.</p>';
        if (bagItemsEl) bagItemsEl.innerHTML = emptyHtml;
        if (summaryItemsEl) summaryItemsEl.innerHTML = emptyHtml;
        return;
      }

      const itemsMarkup = bag.map((item, idx) => `
        <div class="flex items-center justify-between gap-gutter-md p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest">
          <div class="flex flex-col gap-gutter-xs">
            <span class="font-title text-title-md text-light-on-surface">${item.name}</span>
            <span class="font-mono text-mono-md text-light-secondary tabular-nums">$${(Number(item.price) * Number(item.qty)).toFixed(2)}</span>
          </div>
          <div class="flex items-center gap-gutter-xs">
            <button type="button" data-qty-idx="${idx}" data-qty-delta="-1" aria-label="Decrease quantity" class="w-[32px] h-[32px] rounded border border-light-outline-variant hover:bg-light-surface-container flex items-center justify-center font-mono text-mono-md">-</button>
            <span class="font-mono text-mono-md tabular-nums px-gutter-xs">${item.qty}</span>
            <button type="button" data-qty-idx="${idx}" data-qty-delta="1" aria-label="Increase quantity" class="w-[32px] h-[32px] rounded border border-light-outline-variant hover:bg-light-surface-container flex items-center justify-center font-mono text-mono-md">+</button>
          </div>
        </div>
      `).join('');

      if (bagItemsEl) bagItemsEl.innerHTML = itemsMarkup;
      if (summaryItemsEl) summaryItemsEl.innerHTML = itemsMarkup;

      document.querySelectorAll('[data-qty-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.qtyIdx);
          const delta = Number(btn.dataset.qtyDelta);
          bag[idx].qty += delta;
          if (bag[idx].qty <= 0) bag.splice(idx, 1);
          renderBag();
        });
      });
    }

    function addItemToBag(name, price, qty = 1) {
      const existing = bag.find((i) => i.name === name);
      if (existing) existing.qty += qty;
      else bag.push({ name, price: Number(price), qty });
      renderBag();
    }

    function openBagDrawer() {
      if (bagDrawer) bagDrawer.removeAttribute('hidden');
    }

    function bindAddToBagButtons(scope = document) {
      scope.querySelectorAll('.add-to-bag-btn').forEach((btn) => {
        if (btn.dataset.bound === '1') return;
        btn.dataset.bound = '1';
        btn.addEventListener('click', () => {
          const name = btn.dataset.addItem;
          const price = Number(btn.dataset.addPrice);
          addItemToBag(name, price, 1);
          if (checkoutStatus) checkoutStatus.setAttribute('hidden', '');
          openBagDrawer();
          showToast(`Added "${name}" to your bag.`, 'local_cafe');
        });
      });
    }

    bindAddToBagButtons(document);

    if (openBagBtn) openBagBtn.addEventListener('click', openBagDrawer);
    if (closeBagBtn) closeBagBtn.addEventListener('click', () => bagDrawer.setAttribute('hidden', ''));
    if (bagDrawer) {
      bagDrawer.addEventListener('click', (e) => {
        if (e.target === bagDrawer) bagDrawer.setAttribute('hidden', '');
      });
    }
    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', () => {
        bagDrawer.setAttribute('hidden', '');
        const checkoutEl = document.getElementById('checkout');
        if (checkoutEl) checkoutEl.scrollIntoView({ behavior: 'smooth' });
      });
    }

    // Promo codes
    function applyPromoCode(rawCode, notify = false) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (promoInput) promoInput.value = code;
      const spec = PROMO_CODES[code];
      if (!spec) {
        appliedPromo = null;
        if (promoStatus) {
          promoStatus.textContent = 'Code not recognized. Try WINTER15, COZY20, or CHAI10.';
          promoStatus.className = 'font-body text-body-md text-error';
          promoStatus.removeAttribute('hidden');
        }
        renderBag();
        return;
      }

      const subtotal = bag.reduce((s, item) => s + Number(item.price) * Number(item.qty), 0);
      appliedPromo = code;
      if (promoStatus) {
        if (subtotal < spec.minSubtotal) {
          promoStatus.textContent = `${code} saved! Add $${(spec.minSubtotal - subtotal).toFixed(2)} more to unlock ${spec.label}.`;
          promoStatus.className = 'font-body text-body-md text-light-secondary';
        } else {
          promoStatus.textContent = `${code} applied — ${spec.label}.`;
          promoStatus.className = 'font-body text-body-md text-light-primary';
        }
        promoStatus.removeAttribute('hidden');
      }
      renderBag();
      if (notify) {
        showToast(`Code ${code} copied & applied at checkout!`, 'local_offer');
      }
    }

    if (applyPromoBtn && promoInput) {
      applyPromoBtn.addEventListener('click', () => applyPromoCode(promoInput.value, false));
    }

    // Checkout fulfillment tabs
    const checkoutFulfillBtns = document.querySelectorAll('.checkout-fulfill-btn');
    const checkoutAddressFields = document.getElementById('checkout-address-fields');
    const checkoutPickupFields = document.getElementById('checkout-pickup-fields');
    checkoutFulfillBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        checkoutFulfill = btn.dataset.checkoutFulfill;
        checkoutFulfillBtns.forEach((b) => {
          const selected = b === btn;
          b.setAttribute('aria-selected', selected ? 'true' : 'false');
          b.className = selected
            ? 'checkout-fulfill-btn inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[44px] rounded bg-light-primary text-light-on-primary transition-colors duration-state-change ease-state-change'
            : 'checkout-fulfill-btn inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[44px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container transition-colors duration-state-change ease-state-change';
        });
        if (checkoutFulfill === 'pickup') {
          if (checkoutAddressFields) checkoutAddressFields.setAttribute('hidden', '');
          if (checkoutPickupFields) checkoutPickupFields.removeAttribute('hidden');
        } else {
          if (checkoutPickupFields) checkoutPickupFields.setAttribute('hidden', '');
          if (checkoutAddressFields) checkoutAddressFields.removeAttribute('hidden');
        }
        renderBag();
      });
    });

    // Payment method toggle
    const payTabs = document.querySelectorAll('.pay-tab');
    const cardFields = document.getElementById('card-fields');
    const expressFields = document.getElementById('express-fields');
    payTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const method = btn.dataset.payMethod;
        payTabs.forEach((b) => {
          const selected = b === btn;
          b.setAttribute('aria-selected', selected ? 'true' : 'false');
          b.className = selected
            ? 'pay-tab inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[44px] rounded bg-light-surface-container border border-light-primary text-light-on-surface'
            : 'pay-tab inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[44px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant';
        });
        if (method === 'card') {
          if (cardFields) cardFields.removeAttribute('hidden');
          if (expressFields) expressFields.setAttribute('hidden', '');
        } else {
          if (cardFields) cardFields.setAttribute('hidden', '');
          if (expressFields) expressFields.removeAttribute('hidden');
        }
      });
    });

    // Checkout form submit -> real backend order creation
    const checkoutForm = document.getElementById('checkout-form');
    const emailInput = document.getElementById('checkout-email');
    const emailError = document.getElementById('email-error');
    const formError = document.getElementById('form-error');
    const checkoutGrid = document.getElementById('checkout-grid');
    const checkoutConfirmation = document.getElementById('checkout-confirmation');
    const confirmSubtitle = document.getElementById('confirm-subtitle');
    const confirmDetails = document.getElementById('confirm-details');
    const newOrderBtn = document.getElementById('new-order-btn');

    if (checkoutForm) {
      checkoutForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (emailError) emailError.setAttribute('hidden', '');
        if (formError) formError.setAttribute('hidden', '');

        if (bag.length === 0) {
          if (formError) {
            formError.textContent = 'Please add at least one item to your bag before paying.';
            formError.removeAttribute('hidden');
          }
          return;
        }

        const email = emailInput ? emailInput.value.trim() : '';
        if (!email || !email.includes('@')) {
          if (emailError) emailError.removeAttribute('hidden');
          if (emailInput) emailInput.focus();
          return;
        }

        let destination = 'Local Delivery';
        if (checkoutFulfill === 'pickup') {
          const checkedCafe = document.querySelector('input[name="pickup-cafe"]:checked');
          destination = checkedCafe ? checkedCafe.value : 'SoHo Tasting Bar · 142 Mercer St';
        } else {
          const street = (document.getElementById('checkout-street')?.value || '').trim();
          const city = (document.getElementById('checkout-city')?.value || '').trim();
          const zip = (document.getElementById('checkout-zip')?.value || '').trim();
          destination = [street, city, zip].filter(Boolean).join(', ') || 'Local Delivery';
        }

        const submitBtn = document.getElementById('pay-submit-btn');
        if (submitBtn) submitBtn.disabled = true;

        let createdOrder;
        try {
          const data = await apiFetch('/api/orders', {
            method: 'POST',
            body: JSON.stringify({
              email,
              items: bag,
              fulfillment: checkoutFulfill,
              destination,
              promoCode: appliedPromo,
            }),
          });
          createdOrder = data.order;
        } catch {
          const { subtotal, discount, shipping, tax, total } = computeTotals();
          createdOrder = {
            id: `CB-${Math.floor(10000 + Math.random() * 90000)}`,
            email,
            status: 'Confirmed',
            fulfillment: checkoutFulfill,
            destination,
            promoCode: appliedPromo,
            items: bag.slice(),
            subtotal,
            discount,
            shipping,
            tax,
            total,
            createdAt: new Date().toISOString(),
          };
          saveLocalOrder(createdOrder);
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }

        if (confirmSubtitle) {
          confirmSubtitle.textContent = `Order #${createdOrder.id} · Receipt sent to ${email}`;
        }
        if (confirmDetails) {
          confirmDetails.innerHTML = `
            <div class="flex items-center justify-between gap-2">
              <span class="font-title text-title-md text-light-on-surface">Fulfillment</span>
              <span class="font-body text-body-md text-light-on-surface-variant text-right">${createdOrder.fulfillment === 'pickup' ? 'Café Pickup' : createdOrder.fulfillment === 'delivery' ? 'Fresh Local Courier' : '2-Day Express Shipping'} · ${createdOrder.destination}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="font-title text-title-md text-light-on-surface">Items</span>
              <span class="font-mono text-mono-md text-light-on-surface-variant tabular-nums">${createdOrder.items.reduce((s, i) => s + Number(i.qty), 0)}</span>
            </div>
            ${createdOrder.promoCode ? `<div class="flex items-center justify-between"><span class="font-title text-title-md text-light-on-surface">Promo applied</span><span class="font-mono text-mono-md text-light-primary">${createdOrder.promoCode} (-$${Number(createdOrder.discount).toFixed(2)})</span></div>` : ''}
            <div class="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant">
              <span class="font-title text-title-lg text-light-on-surface">Total paid</span>
              <span class="font-mono text-mono-md text-light-secondary tabular-nums">$${Number(createdOrder.total).toFixed(2)}</span>
            </div>
          `;
        }

        bag = [];
        appliedPromo = null;
        if (promoInput) promoInput.value = '';
        if (promoStatus) promoStatus.setAttribute('hidden', '');
        renderBag();

        if (checkoutGrid) checkoutGrid.setAttribute('hidden', '');
        if (checkoutConfirmation) checkoutConfirmation.removeAttribute('hidden');
        showToast(`Order #${createdOrder.id} confirmed!`, 'verified');
      });
    }

    if (newOrderBtn) {
      newOrderBtn.addEventListener('click', () => {
        if (checkoutConfirmation) checkoutConfirmation.setAttribute('hidden', '');
        if (checkoutGrid) checkoutGrid.removeAttribute('hidden');
      });
    }

    // Newsletter form -> real backend persistence
    const newsletterForm = document.getElementById('newsletter-form');
    const newsletterEmail = document.getElementById('newsletter-email');
    const newsletterStatus = document.getElementById('newsletter-status');
    if (newsletterForm && newsletterStatus) {
      newsletterForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = newsletterEmail ? newsletterEmail.value.trim() : '';
        try {
          const data = await apiFetch('/api/newsletter', {
            method: 'POST',
            body: JSON.stringify({ email }),
          });
          newsletterStatus.textContent = data.message || 'You are on the list! Use code WINTER15 for 15% off.';
        } catch {
          newsletterStatus.textContent = 'You are on the winter list! Use code WINTER15 for 15% off.';
        }
        newsletterStatus.removeAttribute('hidden');
        newsletterForm.reset();
        showToast('Subscribed to winter drops!', 'mail');
      });
    }

    // Initial hydration
    updateAuthUI();
    renderBag();
    loadSeasonalData();

    // Verify stored session against backend
    if (authToken) {
      apiFetch('/api/auth/me')
        .then((data) => {
          if (data && data.user) saveSession(authToken, data.user);
        })
        .catch((err) => {
          if (err.status === 401) saveSession(null, null);
        });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startStore, { once: true });
  } else {
    startStore();
  }
})();
