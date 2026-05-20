(function() {
    'use strict';
    
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    
    let W, H;
    let dpr = 1;
    let isMobile = false;
    let autoJumpEnabled = false;
    
    function detectMobile() {
        isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
    }
    
    function resize() {
        detectMobile();
        const logicalWidth = window.innerWidth;
        const logicalHeight = window.innerHeight;
        canvas.width = logicalWidth * dpr;
        canvas.height = logicalHeight * dpr;
        canvas.style.width = logicalWidth + 'px';
        canvas.style.height = logicalHeight + 'px';
        ctx.scale(dpr, dpr);
        W = logicalWidth;
        H = logicalHeight;
    }
    resize();
    window.addEventListener('resize', resize);
    
    // Touch control variables
    let touchStartX = 0;
    let touchCurrentX = 0;
    let touchActive = false;
    let targetMoveX = 0;
    
    // Mobile optimization: reduce particles/effects on mobile
    const MAX_PARTICLES = isMobile ? 30 : 100;
    const BG_PARTICLE_COUNT = isMobile ? 15 : 25;
    const AMBIENT_DETAIL_COUNT = isMobile ? 0.5 : 1;
    
    // Audio System
    const AudioSystem = {
        ctx: null,
        init() {
            try {
                this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            } catch(e) {}
        },
        play(type) {
            if (!this.ctx) return;
            try {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                
                const now = this.ctx.currentTime;
                
                switch(type) {
                    case 'jump':
                        osc.frequency.setValueAtTime(300, now);
                        osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
                        gain.gain.setValueAtTime(0.2, now);
                        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
                        osc.start(now);
                        osc.stop(now + 0.1);
                        break;
                    case 'land':
                        osc.frequency.setValueAtTime(150, now);
                        osc.frequency.exponentialRampToValueAtTime(80, now + 0.05);
                        gain.gain.setValueAtTime(0.15, now);
                        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
                        osc.start(now);
                        osc.stop(now + 0.05);
                        break;
                    case 'coin':
                        osc.frequency.setValueAtTime(800, now);
                        osc.frequency.setValueAtTime(1000, now + 0.05);
                        gain.gain.setValueAtTime(0.15, now);
                        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
                        osc.start(now);
                        osc.stop(now + 0.1);
                        break;
                    case 'death':
                        osc.type = 'sawtooth';
                        osc.frequency.setValueAtTime(400, now);
                        osc.frequency.exponentialRampToValueAtTime(50, now + 0.5);
                        gain.gain.setValueAtTime(0.2, now);
                        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
                        osc.start(now);
                        osc.stop(now + 0.5);
                        break;
                    case 'checkpoint':
                        osc.frequency.setValueAtTime(400, now);
                        osc.frequency.setValueAtTime(500, now + 0.1);
                        osc.frequency.setValueAtTime(600, now + 0.2);
                        osc.frequency.setValueAtTime(800, now + 0.3);
                        gain.gain.setValueAtTime(0.2, now);
                        gain.gain.setValueAtTime(0.2, now + 0.35);
                        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
                        osc.start(now);
                        osc.stop(now + 0.4);
                        break;
                    case 'gameover':
                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(300, now);
                        osc.frequency.exponentialRampToValueAtTime(100, now + 0.3);
                        gain.gain.setValueAtTime(0.2, now);
                        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
                        osc.start(now);
                        osc.stop(now + 0.3);
                        break;
                }
            } catch(e) {}
        }
    };
    
    // Game State
    const GameState = {
        MENU: 'menu',
        PLAYING: 'playing',
        GAMEOVER: 'gameover',
        SKINS: 'skins'
    };
    
    // Game Variables
    let state = GameState.MENU;
    let height = 0;
    let maxHeight = 0;
    let bestHeight = parseInt(localStorage.getItem('towerchaos_best') || '0');
    let coins = parseInt(localStorage.getItem('towerchaos_coins') || '0');
    let coinsThisRun = 0;
    let checkpointHeight = 0;
    let currentCheckpoint = 0;
    let screenShake = { x: 0, y: 0, intensity: 0 };
    let timeScale = 1;
    
    // Skins - Neon Sci-Fi Characters
    const SKINS = [
        { id: 'neon', name: 'Neon Runner', color: '#00ffff', accent: '#8b5cf6', price: 0, unlocked: true, trail: 'cyan' },
        { id: 'void', name: 'Void Ghost', color: '#1a0a2e', accent: '#a855f7', price: 15, unlocked: false, trail: 'purple' },
        { id: 'plasma', name: 'Plasma Core', color: '#0066ff', accent: '#00ccff', price: 30, unlocked: false, trail: 'electric' },
        { id: 'inferno', name: 'Inferno', color: '#ff3300', accent: '#ff9900', price: 50, unlocked: false, trail: 'fire' },
        { id: 'toxic', name: 'Toxic Pulse', color: '#00ff66', accent: '#33ff00', price: 75, unlocked: false, trail: 'toxic' },
        { id: 'galaxy', name: 'Galaxy Walker', color: '#1a0033', accent: '#ff00ff', price: 100, unlocked: false, trail: 'stars' },
        { id: 'gold', name: 'Gold Reactor', color: '#ffd700', accent: '#ffffff', price: 150, unlocked: false, trail: 'gold' },
        { id: 'ninja', name: 'Cyber Ninja', color: '#0a0a0a', accent: '#ff0044', price: 200, unlocked: false, trail: 'blade' },
        { id: 'frozen', name: 'Frozen Echo', color: '#00ffff', accent: '#ffffff', price: 250, unlocked: false, trail: 'ice' },
        { id: 'shadow', name: 'Shadow Byte', color: '#0d0d0d', accent: '#00ff00', price: 300, unlocked: false, trail: 'glitch' },
        { id: 'mythic', name: 'Mythic Prism', color: '#ff00ff', accent: '#ffff00', price: 500, unlocked: false, trail: 'rainbow' },
        { id: 'diamond', name: 'Crystal Core', color: '#00ffff', accent: '#ff00ff', price: 350, unlocked: false, trail: 'shimmer' },
        { id: 'stealth', name: 'Stealth Ops', color: '#1a1a2e', accent: '#00ffaa', price: 175, unlocked: false, trail: 'tech' },
        { id: 'ember', name: 'Ember Spirit', color: '#ff6600', accent: '#ffcc00', price: 125, unlocked: false, trail: 'embers' },
        { id: 'frost', name: 'Frost Knight', color: '#88ccff', accent: '#ffffff', price: 225, unlocked: false, trail: 'snow' }
    ];
    
    let selectedSkin = localStorage.getItem('towerchaos_skin') || 'neon';
    let unlockedSkins = JSON.parse(localStorage.getItem('towerchaos_unlocked') || '["neon"]');
    let selectedSkinInShop = null;
    
    // Player
    const player = {
        x: 0, y: 0,
        vx: 0, vy: 0,
        width: 30, height: 40,
        grounded: false,
        coyoteTime: 0,
        jumpBuffer: 0,
        jumpHeld: false,
        squash: 1,
        stretch: 1,
        facingRight: true,
        trail: [],
        maxTrail: 8
    };
    
    // Physics Constants
    const GRAVITY = 0.6;
    const JUMP_FORCE = -14;
    const MOVE_SPEED = 6;
    const FRICTION = 0.85;
    const AIR_FRICTION = 0.92;
    const COYOTE_TIME = 8;
    const JUMP_BUFFER_TIME = 8;
    
    // World
    let platforms = [];
    let traps = [];
    let coins_arr = [];
    let particles = [];
    let backgroundObjects = [];

    // Background System - Neon Sci-Fi
    const BG_COLORS = {
        darkBlue: '#0a0a1a',
        black: '#050508',
        cyan: '#00ffff',
        purple: '#8b5cf6',
        cyanDark: '#0891b2',
        purpleDark: '#7c3aed'
    };

    let bgLayers = [];
    let bgParticles = [];
    let bgTime = 0;

    function initBackground() {
        bgLayers = [];
        bgParticles = [];
        
        for (let i = 0; i < 30; i++) {
            bgLayers.push({
                type: 'star',
                x: Math.random() * W,
                y: Math.random() * H * 3,
                size: Math.random() * 1.5 + 0.5,
                speed: 0.02,
                layer: 1,
                opacity: Math.random() * 0.4 + 0.1
            });
        }
        
        for (let i = 0; i < 8; i++) {
            bgLayers.push({
                type: 'glow',
                x: Math.random() * W,
                y: Math.random() * H * 3,
                radius: Math.random() * 150 + 80,
                speed: 0.05,
                layer: 2,
                color: Math.random() > 0.5 ? BG_COLORS.cyan : BG_COLORS.purple,
                opacity: Math.random() * 0.15 + 0.05
            });
        }
        
        for (let i = 0; i < 5; i++) {
            bgLayers.push({
                type: 'glow',
                x: Math.random() * W,
                y: Math.random() * H * 3,
                radius: Math.random() * 100 + 50,
                speed: 0.1,
                layer: 3,
                color: i % 2 === 0 ? BG_COLORS.cyanDark : BG_COLORS.purpleDark,
                opacity: Math.random() * 0.2 + 0.1
            });
        }
        
        for (let i = 0; i < 25; i++) {
            bgParticles.push({
                x: Math.random() * W,
                y: Math.random() * H * 3,
                vx: (Math.random() - 0.5) * 0.3,
                vy: (Math.random() - 0.5) * 0.2,
                size: Math.random() * 3 + 1,
                opacity: Math.random() * 0.5 + 0.2,
                color: Math.random() > 0.5 ? BG_COLORS.cyan : BG_COLORS.purple
            });
        }
    }

    function renderBackground() {
        bgTime += 0.016;
        
        const camY = state === GameState.PLAYING ? player.y - H / 2 : 0;
        const biome = state === GameState.PLAYING ? getCurrentBiome() : null;
        
        // Get biome colors based on height
        let bgColor1, bgColor2, fogColor1, fogColor2;
        
        if (biome) {
            bgColor1 = biome.bg;
            bgColor2 = biome.bgAlt;
            const acc = hexToRgb(biome.accent);
            fogColor1 = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.04)`;
            fogColor2 = `rgba(${Math.floor(acc.r*0.3)}, ${Math.floor(acc.g*0.3)}, ${Math.floor(acc.b*0.3)}, 0.08)`;
        } else {
            bgColor1 = BG_COLORS.darkBlue;
            bgColor2 = BG_COLORS.black;
            fogColor1 = 'rgba(139, 92, 246, 0.03)';
            fogColor2 = 'rgba(0, 255, 255, 0.02)';
        }
        
        const gradient = ctx.createLinearGradient(0, 0, 0, H);
        gradient.addColorStop(0, bgColor1);
        gradient.addColorStop(0.5, bgColor2);
        gradient.addColorStop(1, bgColor1);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, W, H);
        
        // PARALLAX LAYER 1 - Far background (mountains, city skyline, etc)
        if (biome) {
            renderParallaxLayer1(camY, biome);
        }
        
        // PARALLAX LAYER 2 - Mid background (trees, buildings, rocks)
        if (biome) {
            renderParallaxLayer2(camY, biome);
        }
        
        // Atmospheric fog
        const fogGradient = ctx.createRadialGradient(W/2, H/2, 0, W/2, H/2, Math.max(W, H));
        fogGradient.addColorStop(0, fogColor1);
        fogGradient.addColorStop(0.5, fogColor2);
        fogGradient.addColorStop(1, 'rgba(0, 0, 0, 0.1)');
        ctx.fillStyle = fogGradient;
        ctx.fillRect(0, 0, W, H);
        
        // Layer 3 - Near particles/glows
        for (let layer of bgLayers) {
            let renderY = layer.y - camY * layer.speed;
            renderY = ((renderY % (H * 3)) + H * 3) % (H * 3) - H;
            
            if (layer.type === 'star') {
                const twinkle = Math.sin(bgTime * 2 + layer.x) * 0.3 + 0.7;
                ctx.globalAlpha = layer.opacity * twinkle;
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(layer.x, renderY, layer.size, 0, Math.PI * 2);
                ctx.fill();
            } else if (layer.type === 'glow') {
                const pulse = Math.sin(bgTime * 0.5 + layer.x * 0.01) * 0.1 + 0.9;
                
                const r = parseInt(layer.color.slice(1, 3), 16);
                const g = parseInt(layer.color.slice(3, 5), 16);
                const b = parseInt(layer.color.slice(5, 7), 16);
                
                const glow = ctx.createRadialGradient(layer.x, renderY, 0, layer.x, renderY, layer.radius * pulse);
                glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${layer.opacity * pulse})`);
                glow.addColorStop(0.4, `rgba(${r}, ${g}, ${b}, ${layer.opacity * pulse * 0.3})`);
                glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
                
                ctx.fillStyle = glow;
                ctx.fillRect(layer.x - layer.radius, renderY - layer.radius, layer.radius * 2, layer.radius * 2);
            }
        }
        
        for (let p of bgParticles) {
            const wrapY = ((p.y - camY * 0.03) % (H * 3) + H * 3) % (H * 3) - H;
            
            p.x += p.vx;
            if (p.x < -10) p.x = W + 10;
            if (p.x > W + 10) p.x = -10;
            
            const float = Math.sin(bgTime + p.x * 0.1) * 0.3 + 0.7;
            
            const pr = parseInt(p.color.slice(1, 3), 16);
            const pg = parseInt(p.color.slice(3, 5), 16);
            const pb = parseInt(p.color.slice(5, 7), 16);
            
            ctx.globalAlpha = p.opacity * float;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 8;
            ctx.fillStyle = `rgba(${pr}, ${pg}, ${pb}, ${p.opacity * float})`;
            ctx.beginPath();
            ctx.arc(p.x, wrapY, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        }
        
        ctx.globalAlpha = 1;
        
        ctx.strokeStyle = 'rgba(0, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        const gridOffset = (camY * 0.02) % 60;
        for (let y = -gridOffset; y < H; y += 60) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
            ctx.stroke();
        }
        
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.02)';
        for (let x = 0; x < W; x += 80) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, H);
            ctx.stroke();
        }
        
        // AMBIENT BIOME DETAILS
        if (biome) {
            renderAmbientDetails(camY, biome);
        }
    }
    
    // Parallax Layer 1 - Far background elements
    function renderParallaxLayer1(camY, biome) {
        const offset = camY * 0.1;
        
        if (biome.name === 'desert') {
            // Distant dunes
            ctx.fillStyle = 'rgba(60, 45, 30, 0.4)';
            ctx.beginPath();
            ctx.moveTo(0, H * 0.7 - offset);
            for (let x = 0; x <= W; x += 50) {
                ctx.lineTo(x, H * 0.6 - offset + Math.sin(x * 0.02) * 30);
            }
            ctx.lineTo(W, H);
            ctx.lineTo(0, H);
            ctx.fill();
            
            // Ancient ruins silhouettes
            ctx.fillStyle = 'rgba(40, 30, 20, 0.3)';
            for (let i = 0; i < 5; i++) {
                const rx = (i * W / 4 + 100 - offset * 0.5) % (W + 200) - 100;
                const rh = 40 + Math.sin(i) * 20;
                ctx.fillRect(rx, H * 0.5 - offset - rh, 30, rh);
                ctx.fillRect(rx + 5, H * 0.5 - offset - rh - 20, 20, 20);
            }
        }
        
        if (biome.name === 'jungle') {
            // Giant tree trunks in background
            ctx.fillStyle = 'rgba(20, 40, 20, 0.5)';
            for (let i = 0; i < 4; i++) {
                const tx = (i * W / 3 + 150 - offset * 0.3) % (W + 100) - 50;
                const th = 200 + Math.sin(i * 2) * 100;
                ctx.fillRect(tx, H * 0.3 - offset, 40, th);
            }
            
            // Distant waterfall
            const waterfallX = (W * 0.7 - offset * 0.2) % W;
            ctx.fillStyle = 'rgba(100, 180, 255, 0.2)';
            ctx.fillRect(waterfallX, H * 0.3 - offset, 30, 150);
        }
        
        if (biome.name === 'ice') {
            // Snowy mountain peaks
            ctx.fillStyle = 'rgba(180, 200, 220, 0.4)';
            ctx.beginPath();
            ctx.moveTo(0, H * 0.6 - offset);
            for (let x = 0; x <= W; x += 80) {
                ctx.lineTo(x, H * 0.4 - offset - Math.abs(Math.sin(x * 0.015)) * 80);
            }
            ctx.lineTo(W, H * 0.6 - offset);
            ctx.lineTo(W, H);
            ctx.lineTo(0, H);
            ctx.fill();
            
            // Frozen cliffs
            ctx.fillStyle = 'rgba(150, 180, 200, 0.3)';
            for (let i = 0; i < 3; i++) {
                const cx = (i * W / 2 + 200 - offset * 0.4) % (W + 100) - 50;
                ctx.beginPath();
                ctx.moveTo(cx, H * 0.5 - offset);
                ctx.lineTo(cx + 30, H * 0.3 - offset - Math.sin(i) * 40);
                ctx.lineTo(cx + 60, H * 0.5 - offset);
                ctx.fill();
            }
        }
        
        if (biome.name === 'cyber') {
            // City skyline
            ctx.fillStyle = 'rgba(30, 20, 50, 0.6)';
            for (let i = 0; i < 8; i++) {
                const bx = (i * W / 7 + 50 - offset * 0.2) % (W + 50);
                const bh = 100 + Math.sin(i * 1.5) * 80 + Math.sin(bgTime + i) * 10;
                ctx.fillRect(bx, H * 0.4 - offset - bh, 40 + i % 3 * 10, bh);
                
                // Building windows
                ctx.fillStyle = Math.random() > 0.7 ? 'rgba(139, 92, 246, 0.5)' : 'rgba(30, 20, 50, 0.6)';
                for (let wy = 0; wy < bh - 20; wy += 20) {
                    for (let wx = 5; wx < 35; wx += 10) {
                        if (Math.random() > 0.6) {
                            ctx.fillRect(bx + wx, H * 0.4 - offset - bh + wy + 10, 5, 8);
                        }
                    }
                }
                ctx.fillStyle = 'rgba(30, 20, 50, 0.6)';
            }
            
            // Giant hologram billboard
            const hx = (W * 0.3 - offset * 0.3) % W;
            ctx.fillStyle = 'rgba(139, 92, 246, 0.15)';
            ctx.fillRect(hx, H * 0.2 - offset, 120, 80);
            ctx.strokeStyle = 'rgba(139, 92, 246, 0.4)';
            ctx.lineWidth = 2;
            ctx.strokeRect(hx, H * 0.2 - offset, 120, 80);
        }
        
        if (biome.name === 'void') {
            // Floating ruins
            ctx.fillStyle = 'rgba(20, 10, 30, 0.5)';
            for (let i = 0; i < 6; i++) {
                const rx = (i * W / 5 + 100 - offset * 0.15 + Math.sin(bgTime * 0.5 + i) * 20) % (W + 100) - 50;
                const ry = H * 0.4 - offset - Math.sin(i * 0.8) * 100 + Math.sin(bgTime + i) * 10;
                const rr = 20 + Math.sin(i) * 15;
                ctx.beginPath();
                ctx.moveTo(rx, ry - rr);
                ctx.lineTo(rx + rr, ry);
                ctx.lineTo(rx + rr * 0.5, ry + rr);
                ctx.lineTo(rx - rr * 0.5, ry + rr);
                ctx.closePath();
                ctx.fill();
            }
            
            // Strange floating eyes in far distance
            ctx.fillStyle = 'rgba(139, 92, 246, 0.3)';
            for (let i = 0; i < 3; i++) {
                const ex = (i * W / 2 + 300 - offset * 0.05) % W;
                const ey = H * 0.5 - offset + Math.sin(bgTime * 0.3 + i * 2) * 30;
                const size = 5 + Math.sin(bgTime + i) * 2;
                ctx.beginPath();
                ctx.arc(ex, ey, size, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
                ctx.beginPath();
                ctx.arc(ex, ey, size * 0.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = 'rgba(139, 92, 246, 0.3)';
            }
        }
    }
    
    // Parallax Layer 2 - Mid background elements
    function renderParallaxLayer2(camY, biome) {
        const offset = camY * 0.3;
        
        if (biome.name === 'desert') {
            // Cacti silhouettes
            ctx.fillStyle = 'rgba(30, 25, 20, 0.4)';
            for (let i = 0; i < 4; i++) {
                const cx = (i * W / 3 + 80 - offset * 0.6) % (W + 60) - 30;
                const cy = H * 0.7 - offset;
                ctx.fillRect(cx, cy - 50, 8, 50);
                ctx.fillRect(cx - 15, cy - 35, 15, 8);
                ctx.fillRect(cx + 10, cy - 25, 12, 8);
            }
        }
        
        if (biome.name === 'jungle') {
            // Hanging vines
            ctx.strokeStyle = 'rgba(40, 80, 40, 0.4)';
            ctx.lineWidth = 3;
            for (let i = 0; i < 6; i++) {
                const vx = (i * W / 5 + 60 - offset * 0.5) % (W + 40) - 20;
                const sway = Math.sin(bgTime * 1.5 + i) * 10;
                ctx.beginPath();
                ctx.moveTo(vx, H * 0.2 - offset);
                ctx.quadraticCurveTo(vx + sway, H * 0.5 - offset, vx + sway * 0.5, H * 0.8 - offset);
                ctx.stroke();
            }
            
            // Distant fireflies
            ctx.fillStyle = 'rgba(150, 255, 150, 0.6)';
            ctx.shadowColor = '#88ff88';
            ctx.shadowBlur = 10;
            for (let i = 0; i < 8; i++) {
                const fx = (i * 120 + 50 - offset * 0.4) % (W + 50);
                const fy = H * 0.4 - offset + Math.sin(bgTime * 2 + i * 1.5) * 30 + Math.sin(i) * 20;
                const flicker = Math.sin(bgTime * 8 + i * 3) * 0.5 + 0.5;
                ctx.globalAlpha = flicker;
                ctx.beginPath();
                ctx.arc(fx, fy, 2 + flicker * 2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
            ctx.shadowBlur = 0;
        }
        
        if (biome.name === 'ice') {
            // Ice crystals
            ctx.fillStyle = 'rgba(200, 230, 255, 0.3)';
            for (let i = 0; i < 5; i++) {
                const ix = (i * W / 4 + 100 - offset * 0.5) % W;
                const iy = H * 0.6 - offset + Math.sin(i) * 30;
                const shimmer = Math.sin(bgTime * 3 + i * 2) * 0.3 + 0.7;
                ctx.globalAlpha = shimmer * 0.5;
                ctx.beginPath();
                ctx.moveTo(ix, iy - 15);
                ctx.lineTo(ix + 8, iy);
                ctx.lineTo(ix, iy + 15);
                ctx.lineTo(ix - 8, iy);
                ctx.closePath();
                ctx.fill();
            }
            ctx.globalAlpha = 1;
            
            // Snow particles falling
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            for (let i = 0; i < 20; i++) {
                const sx = (i * 50 + Math.sin(i) * 20 - offset * 0.2) % W;
                const sy = ((H * 0.2 - offset + i * 30 + bgTime * 30) % (H * 0.8 + H * 0.2));
                ctx.beginPath();
                ctx.arc(sx, sy, 1 + Math.sin(i) * 0.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        
        if (biome.name === 'cyber') {
            // Neon signs
            for (let i = 0; i < 4; i++) {
                const nx = (i * W / 3 + 100 - offset * 0.4) % W;
                const ny = H * 0.5 - offset + Math.sin(i) * 40;
                const colors = ['#8b5cf6', '#00ffff', '#ff00ff', '#00ff00'];
                ctx.strokeStyle = colors[i % 4];
                ctx.lineWidth = 2;
                ctx.globalAlpha = 0.6 + Math.sin(bgTime * 4 + i) * 0.2;
                ctx.strokeRect(nx, ny, 40 + i * 10, 20);
                
                // Flickering text lines
                ctx.fillStyle = colors[i % 4];
                ctx.fillRect(nx + 5, ny + 5, 30 + i * 3, 2);
            }
            ctx.globalAlpha = 1;
            
            // Digital rain effect
            ctx.fillStyle = 'rgba(0, 255, 255, 0.3)';
            for (let i = 0; i < 15; i++) {
                const dx = (i * W / 14 + 20 - offset * 0.3) % W;
                const dy = (H * 0.3 - offset + (bgTime * 100 + i * 40) % (H * 0.5));
                const alpha = Math.sin((bgTime * 5 + i) % 3.14) * 0.3 + 0.3;
                ctx.globalAlpha = alpha;
                ctx.fillRect(dx, dy, 2, 15 + Math.sin(i) * 10);
            }
            ctx.globalAlpha = 1;
        }
        
        if (biome.name === 'void') {
            // Glitch distortion lines
            ctx.fillStyle = 'rgba(139, 92, 246, 0.4)';
            for (let i = 0; i < 8; i++) {
                if (Math.random() > 0.95) {
                    const gx = Math.random() * W;
                    const gy = H * 0.3 - offset + Math.random() * H * 0.5;
                    const gw = 20 + Math.random() * 100;
                    ctx.globalAlpha = 0.3;
                    ctx.fillRect(gx, gy, gw, 2);
                }
            }
            ctx.globalAlpha = 1;
            
            // Floating debris
            ctx.fillStyle = 'rgba(50, 30, 60, 0.5)';
            for (let i = 0; i < 10; i++) {
                const dx = (i * W / 9 + 30 - offset * 0.25 + Math.sin(bgTime + i) * 20) % W;
                const dy = H * 0.4 - offset + Math.sin(bgTime * 0.5 + i * 1.5) * 50 + Math.cos(i) * 30;
                const rotate = bgTime + i;
                ctx.save();
                ctx.translate(dx, dy);
                ctx.rotate(rotate);
                ctx.fillRect(-5, -3, 10, 6);
                ctx.restore();
            }
            
            // Dark particles
            ctx.fillStyle = 'rgba(80, 40, 100, 0.4)';
            ctx.shadowColor = '#8b5cf6';
            ctx.shadowBlur = 5;
            for (let i = 0; i < 12; i++) {
                const px = (i * 80 + 40 - offset * 0.35) % W;
                const py = H * 0.5 - offset + Math.sin(bgTime * 0.8 + i) * 40;
                const pulse = Math.sin(bgTime * 3 + i * 2) * 0.5 + 0.5;
                ctx.globalAlpha = pulse * 0.5;
                ctx.beginPath();
                ctx.arc(px, py, 2 + pulse * 2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
            ctx.shadowBlur = 0;
        }
    }
    
    // Ambient details - floating particles, birds, effects
    function renderAmbientDetails(camY, biome) {
        if (isMobile) return;
        
        const time = Date.now() / 1000;
        
        if (biome.name === 'desert') {
            // Sand wind particles
            ctx.fillStyle = 'rgba(212, 165, 116, 0.4)';
            for (let i = 0; i < 15; i++) {
                const sx = (i * W / 14 + time * 30 - camY * 0.05) % W;
                const sy = ((time * 20 + i * 50 + camY * 0.02) % (H + 100)) - 50;
                ctx.globalAlpha = 0.3 + Math.sin(time * 2 + i) * 0.2;
                ctx.beginPath();
                ctx.arc(sx, sy, 1 + Math.random(), 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
            
            // Heat shimmer
            ctx.fillStyle = 'rgba(255, 200, 100, 0.02)';
            for (let i = 0; i < 3; i++) {
                const sy = H * 0.3 + i * 50;
                const wave = Math.sin(time * 3 + i) * 20;
                ctx.fillRect(0, sy + wave, W, 30);
            }
            
            // Distant birds occasionally
            if (Math.random() > 0.995) {
                ctx.strokeStyle = 'rgba(50, 40, 30, 0.3)';
                ctx.lineWidth = 2;
                const birdX = (W + 50 - time * 50) % W;
                ctx.beginPath();
                ctx.moveTo(birdX, H * 0.2 - camY * 0.1);
                ctx.quadraticCurveTo(birdX + 10, H * 0.18 - camY * 0.1, birdX + 20, H * 0.2 - camY * 0.1);
                ctx.stroke();
            }
        }
        
        if (biome.name === 'jungle') {
            // Falling leaves
            ctx.fillStyle = 'rgba(74, 124, 67, 0.5)';
            for (let i = 0; i < 8; i++) {
                const lx = (i * W / 7 + 30 - camY * 0.1 + time * 10) % W;
                const ly = ((time * 15 + i * 80 + camY * 0.05) % (H + 50)) - 25;
                const rotation = time * 2 + i;
                ctx.save();
                ctx.translate(lx, ly);
                ctx.rotate(rotation);
                ctx.globalAlpha = 0.4 + Math.sin(time + i) * 0.2;
                ctx.beginPath();
                ctx.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
            ctx.globalAlpha = 1;
            
            // Occasional monkey in background (rare)
            if (Math.random() > 0.998) {
                const mx = (W - time * 80) % W;
                const my = H * 0.35 - camY * 0.15 + Math.sin(time * 3) * 20;
                ctx.fillStyle = 'rgba(60, 40, 30, 0.4)';
                ctx.beginPath();
                ctx.arc(mx, my, 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillRect(mx - 4, my + 5, 8, 10);
            }
            
            // Birds in distance
            if (Math.random() > 0.99) {
                ctx.strokeStyle = 'rgba(30, 50, 30, 0.3)';
                ctx.lineWidth = 1;
                const birdX = (W + 30 - time * 60) % W;
                ctx.beginPath();
                ctx.moveTo(birdX, H * 0.25 - camY * 0.08);
                ctx.quadraticCurveTo(birdX + 5, H * 0.23 - camY * 0.08, birdX + 10, H * 0.25 - camY * 0.08);
                ctx.stroke();
            }
        }
        
        if (biome.name === 'ice') {
            // More snow particles
            ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
            for (let i = 0; i < 25; i++) {
                const sx = (i * W / 24 + Math.sin(i * 0.5) * 20 - camY * 0.08) % W;
                const sy = ((time * 40 + i * 25 + camY * 0.03) % (H + 30));
                const drift = Math.sin(time + i) * 3;
                ctx.globalAlpha = 0.4 + Math.sin(time * 2 + i) * 0.3;
                ctx.beginPath();
                ctx.arc(sx + drift, sy, 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
            
            // Frozen fog wisps
            ctx.fillStyle = 'rgba(200, 230, 255, 0.1)';
            for (let i = 0; i < 4; i++) {
                const fx = (i * W / 3 + 50 - camY * 0.12 + Math.sin(time * 0.5 + i) * 30) % W;
                const fy = H * 0.6 - camY * 0.1 + Math.sin(time * 0.3 + i * 0.5) * 20;
                const fw = 80 + Math.sin(i) * 40;
                ctx.globalAlpha = 0.15 + Math.sin(time + i) * 0.05;
                ctx.beginPath();
                ctx.ellipse(fx, fy, fw, 20, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        }
        
        if (biome.name === 'cyber') {
            // Scanlines effect
            ctx.fillStyle = 'rgba(139, 92, 246, 0.02)';
            for (let y = 0; y < H; y += 4) {
                if (Math.floor((time * 10 + y) % 8) === 0) {
                    ctx.fillRect(0, y, W, 2);
                }
            }
            
            // Flying drones (rare)
            if (Math.random() > 0.997) {
                const dx = (W + 50 - time * 100) % W;
                const dy = H * 0.3 - camY * 0.1;
                ctx.fillStyle = 'rgba(139, 92, 246, 0.5)';
                ctx.shadowColor = '#8b5cf6';
                ctx.shadowBlur = 10;
                ctx.beginPath();
                ctx.arc(dx, dy, 5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillRect(dx - 10, dy - 2, 20, 4);
                ctx.shadowBlur = 0;
            }
            
            // Hologram flicker
            if (Math.random() > 0.98) {
                ctx.fillStyle = 'rgba(0, 255, 255, 0.1)';
                ctx.fillRect(Math.random() * W, Math.random() * H * 0.5, W * 0.3, H * 0.2);
            }
        }
        
        if (biome.name === 'void') {
            // Glitch effect
            if (Math.random() > 0.97) {
                const gx = Math.random() * W;
                const gy = Math.random() * H;
                const gw = 50 + Math.random() * 200;
                ctx.fillStyle = Math.random() > 0.5 ? 'rgba(139, 92, 246, 0.2)' : 'rgba(0, 0, 0, 0.3)';
                ctx.fillRect(gx, gy, gw, 3 + Math.random() * 10);
            }
            
            // Distortion waves
            ctx.strokeStyle = 'rgba(139, 92, 246, 0.1)';
            ctx.lineWidth = 2;
            const waveCount = 2;
            for (let w = 0; w < waveCount; w++) {
                const waveY = H * 0.4 - camY * 0.15 + Math.sin(time + w) * 50 + w * 100;
                const waveAmp = 20 + Math.sin(time * 2 + w) * 10;
                ctx.globalAlpha = 0.1 + Math.sin(time + w) * 0.05;
                ctx.beginPath();
                for (let x = 0; x < W; x += 10) {
                    const y = waveY + Math.sin(x * 0.02 + time + w) * waveAmp;
                    if (x === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
            
            // Unstable geometry flicker
            ctx.fillStyle = 'rgba(20, 10, 30, 0.3)';
            for (let i = 0; i < 5; i++) {
                if (Math.random() > 0.92) {
                    const fx = (i * W / 4 + 100 - camY * 0.2 + Math.random() * 50) % W;
                    const fy = H * 0.5 - camY * 0.1 + Math.random() * 100;
                    ctx.fillRect(fx - 10, fy - 10, 20 + Math.random() * 30, 20 + Math.random() * 30);
                }
            }
        }
    }
    
    const PLATFORM_WIDTH_MIN = 80;
    const PLATFORM_WIDTH_MAX = 180;
    const PLATFORM_HEIGHT = 20;
    const VERTICAL_GAP_MIN = 80;
    const VERTICAL_GAP_MAX = 140;
    const HORIZONTAL_OFFSET_MAX = 200;
    
    // Biome System - Detailed Visual Settings
    const BIOMES = [
        { 
            name: 'desert', start: 0, 
            bg: '#1a1510', bgAlt: '#2a1f15',
            platforms: '#d4a574', accent: '#c9956c', highlight: '#f0d9b5',
            decorations: ['sand', 'cracks', 'dust'],
            particles: { color: '#d4a574', count: 2 },
            shimmer: { color: 'rgba(255,200,100,0.1)', speed: 0.02 }
        },
        { 
            name: 'jungle', start: 200, 
            bg: '#0a1a0a', bgAlt: '#0f2515',
            platforms: '#2d5a27', accent: '#4a7c43', highlight: '#6ba85c',
            decorations: ['leaves', 'vines', 'moss'],
            particles: { color: '#6ba85c', count: 3 },
            shimmer: { color: 'rgba(100,200,100,0.08)', speed: 0.03 }
        },
        { 
            name: 'ice', start: 500, 
            bg: '#0a1520', bgAlt: '#102030',
            platforms: '#7cc8e8', accent: '#a8dcf0', highlight: '#ffffff',
            decorations: ['crystals', 'snow', 'frost'],
            particles: { color: '#ffffff', count: 4 },
            shimmer: { color: 'rgba(150,220,255,0.15)', speed: 0.04 }
        },
        { 
            name: 'cyber', start: 800, 
            bg: '#0f0a1a', bgAlt: '#150f25',
            platforms: '#8b5cf6', accent: '#a78bfa', highlight: '#c4b5fd',
            decorations: ['lines', 'panels', 'glow'],
            particles: { color: '#c4b5fd', count: 3 },
            shimmer: { color: 'rgba(139,92,246,0.2)', speed: 0.05 }
        },
        { 
            name: 'void', start: 1200, 
            bg: '#050208', bgAlt: '#0a0410',
            platforms: '#1a0a25', accent: '#8b5cf6', highlight: '#c4b5fd',
            decorations: ['glitch', 'void', 'distortion'],
            particles: { color: '#8b5cf6', count: 5 },
            shimmer: { color: 'rgba(139,92,246,0.25)', speed: 0.08 }
        }
    ];
    
    let biomeParticles = [];
    let biomeDecorations = [];
    
    function initBiomeDecorations() {
        biomeParticles = [];
        biomeDecorations = [];
    }
    
    function getCurrentBiome() {
        let biome = BIOMES[0];
        for (let b of BIOMES) {
            if (height >= b.start) biome = b;
        }
        return biome;
    }
    
    // Trap Types
    const TRAP_TYPES = ['moving', 'falling', 'hammer', 'push', 'laser', 'ice', 'bounce', 'fake', 'wind', 'gravity', 'walls', 'swing', 'laserGate', 'collapsing'];

    let voidWaveActive = false;
    let voidWaveTimer = 0;
    
    let autoJumpCooldown = 0;
    
    // Input
    const input = {
        left: false,
        right: false,
        jump: false,
        jumpPressed: false,
        touchX: 0,
        touchActive: false
    };
    
    let inputCooldown = { left: 0, right: 0, jump: 0 };
    let jumpButtonPressed = false;
    let autoJumpButtonPressed = false;
    
    // Platform Generation
    let lastPlatformY = 0;
    let generatedUpTo = 0;
    
    function generatePlatform(y) {
        const biome = getCurrentBiome();
        const difficulty = Math.min(height / 500, 1);
        
        const width = PLATFORM_WIDTH_MIN + Math.random() * (PLATFORM_WIDTH_MAX - PLATFORM_WIDTH_MIN) * (1 - difficulty * 0.3);
        
        let x;
        if (platforms.length === 0) {
            x = W / 2 - width / 2;
        } else {
            const lastPlatform = platforms[platforms.length - 1];
            const lastCenter = lastPlatform.x + lastPlatform.width / 2;
            const maxOffset = HORIZONTAL_OFFSET_MAX * (0.5 + difficulty * 0.5);
            x = lastCenter - width / 2 + (Math.random() - 0.5) * maxOffset * 2;
            x = Math.max(50, Math.min(W - width - 50, x));
        }
        
        const platform = {
            x, y, width, height: PLATFORM_HEIGHT,
            type: 'normal',
            color: biome.platforms,
            cracked: false,
            crackTimer: 0,
            cracking: false
        };
        
        // Cracked platforms (0-300m range)
        if (height > 50 && height < 350 && Math.random() < 0.1 + difficulty * 0.15) {
            platform.type = 'cracked';
            platform.cracked = true;
            platform.crackTimer = 0;
            platform.cracking = false;
        }
        
        // Collapsing platforms (700m+)
        if (height > 700 && Math.random() < 0.05 + (height - 700) * 0.0001) {
            platform.type = 'collapsing';
            platform.collapsing = false;
            platform.collapseTimer = 0;
            platform.triggered = false;
        }
        
        platforms.push(platform);
        
        // Coins
        if (Math.random() < 0.3) {
            const coinX = x + Math.random() * (width - 20) + 10;
            coins_arr.push({ x: coinX, y: y - 30, collected: false, bobOffset: Math.random() * Math.PI * 2 });
        }
        
        // Traps (based on height and difficulty)
        if (height > 20 && Math.random() < 0.15 + difficulty * 0.25) {
            let availableTypes = [];
            
            // Base traps (0-300m)
            availableTypes = ['moving', 'falling', 'hammer', 'push'];
            
            // Laser gates (300m+)
            if (height >= 300) {
                availableTypes.push('laserGate');
            }
            
            // Collapsing traps (700m+)
            if (height >= 700) {
                availableTypes.push('collapsing');
            }
            
            const trapType = availableTypes[Math.floor(Math.random() * availableTypes.length)];
            spawnTrap(trapType, x + width / 2, y);
        }
        
        return platform;
    }
    
    function spawnTrap(type, x, y) {
        switch(type) {
            case 'moving':
                traps.push({
                    type: 'moving', x, y,
                    width: 100, height: 15,
                    vx: (Math.random() > 0.5 ? 1 : -1) * (2 + Math.random() * 2),
                    minX: 50, maxX: W - 150,
                    color: '#ff6b6b'
                });
                break;
            case 'falling':
                traps.push({
                    type: 'falling', x, y,
                    width: 80, height: 15,
                    fallTimer: 0, falling: false, vy: 0,
                    color: '#f97316'
                });
                break;
            case 'hammer':
                traps.push({
                    type: 'hammer', x, y: y - 60,
                    width: 20, height: 60,
                    angle: 0, speed: 0.05 + Math.random() * 0.05,
                    color: '#a1a1aa'
                });
                break;
            case 'push':
                traps.push({
                    type: 'push', x, y: y - 25,
                    width: 40, height: 25,
                    vx: 0, pushDir: 1, pushTimer: 0,
                    color: '#84cc16'
                });
                break;
            case 'laser':
                traps.push({
                    type: 'laser', x, y: y - 100,
                    width: 5, height: 100,
                    active: true, timer: 0, interval: 60 + Math.random() * 60,
                    color: '#ef4444'
                });
                break;
            case 'ice':
                traps.push({
                    type: 'ice', x, y,
                    width: 80 + Math.random() * 60, height: 12,
                    color: '#67e8f9'
                });
                break;
            case 'bounce':
                traps.push({
                    type: 'bounce', x, y,
                    width: 50, height: 15,
                    bounceForce: -20,
                    color: '#fbbf24'
                });
                break;
            case 'fake':
                traps.push({
                    type: 'fake', x, y,
                    width: 60, height: 15,
                    breakTimer: 0, broken: false,
                    color: '#a78bfa'
                });
                break;
            case 'wind':
                traps.push({
                    type: 'wind', x, y,
                    width: 100, height: 200,
                    strength: 3 + Math.random() * 2,
                    direction: Math.random() > 0.5 ? 1 : -1,
                    color: '#22d3d3'
                });
                break;
            case 'gravity':
                traps.push({
                    type: 'gravity', x, y,
                    width: 80, height: 150,
                    strength: 0.3,
                    color: '#6366f1'
                });
                break;
            case 'walls':
                traps.push({
                    type: 'walls', x: x < W / 2 ? 0 : W - 60,
                    y: y - 100,
                    width: 60, height: 150,
                    vx: x < W / 2 ? 2 : -2,
                    color: '#dc2626'
                });
                break;
            case 'swing':
                traps.push({
                    type: 'swing', x, y: y - 80,
                    length: 80,
                    angle: Math.random() * 0.5,
                    angleVel: 0,
                    color: '#f59e0b'
                });
                break;
            case 'laserGate':
                traps.push({
                    type: 'laserGate', x, y: y - 150,
                    width: 4, height: 150,
                    active: false,
                    warning: false,
                    timer: 0,
                    warningTime: 40,
                    activeTime: 30,
                    interval: 90 + Math.random() * 30,
                    color: '#ff0044'
                });
                break;
            case 'collapsing':
                traps.push({
                    type: 'collapsing', x, y: y - 20,
                    width: 60, height: 20,
                    triggered: false,
                    timer: 0,
                    delay: 60,
                    falling: false,
                    vy: 0,
                    color: '#dc2626'
                });
                break;
        }
    }
    
    // Particles
    function spawnParticle(x, y, vx, vy, color, life, size) {
        if (particles.length < MAX_PARTICLES) {
            particles.push({ x, y, vx, vy, color, life, maxLife: life, size });
        }
    }
    
    function spawnLandingDust(x, y) {
        const count = isMobile ? 4 : 8;
        for (let i = 0; i < count; i++) {
            const angle = Math.PI + (Math.random() - 0.5) * Math.PI;
            const speed = 2 + Math.random() * 3;
            spawnParticle(
                x, y,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed - 1,
                '#ffffff',
                20 + Math.random() * 10,
                3 + Math.random() * 3
            );
        }
    }
    
    function spawnJumpEffect(x, y) {
        const count = isMobile ? 3 : 5;
        for (let i = 0; i < count; i++) {
            spawnParticle(
                x + (Math.random() - 0.5) * 20,
                y,
                (Math.random() - 0.5) * 3,
                Math.random() * 2,
                '#4ade80',
                15,
                2 + Math.random() * 2
            );
        }
    }
    
    // Initialize
    function init() {
        platforms = [];
        traps = [];
        coins_arr = [];
        particles = [];
        height = 0;
        maxHeight = 0;
        coinsThisRun = 0;
        checkpointHeight = currentCheckpoint;
        
        player.x = W / 2;
        player.y = H - 100;
        player.vx = 0;
        player.vy = 0;
        player.grounded = false;
        player.coyoteTime = 0;
        player.jumpBuffer = 0;
        player.squash = 1;
        player.stretch = 1;
        player.trail = [];
        
        lastPlatformY = H - 50;
        generatedUpTo = H - 50;
        
        const startPlatform = { x: W / 2 - 100, y: H - 50, width: 200, height: PLATFORM_HEIGHT, type: 'normal', color: getCurrentBiome().platforms };
        platforms.push(startPlatform);
        
        while (generatedUpTo > -H) {
            generatedUpTo -= VERTICAL_GAP_MIN + Math.random() * (VERTICAL_GAP_MAX - VERTICAL_GAP_MIN);
            generatePlatform(generatedUpTo);
        }
    }
    
    function respawnAtCheckpoint() {
        // Find nearest platform above checkpoint
        let spawnY = checkpointHeight * 10 + H / 2;
        let spawnPlatform = null;
        
        for (let p of platforms) {
            if (p.y > spawnY - 50 && p.y < spawnY + 200) {
                spawnPlatform = p;
                break;
            }
        }
        
        if (!spawnPlatform) {
            spawnPlatform = platforms[Math.min(Math.floor((H - spawnY) / 100), platforms.length - 1)];
        }
        
        player.x = spawnPlatform.x + spawnPlatform.width / 2;
        player.y = spawnPlatform.y - player.height;
        player.vx = 0;
        player.vy = 0;
        player.grounded = true;
        player.coyoteTime = COYOTE_TIME;
    }
    
    // Update
    function update() {
        if (state !== GameState.PLAYING) return;
        
        const biome = getCurrentBiome();
        
        // Input cooldowns
        if (inputCooldown.left > 0) inputCooldown.left--;
        if (inputCooldown.right > 0) inputCooldown.right--;
        if (inputCooldown.jump > 0) inputCooldown.jump--;
        if (autoJumpCooldown > 0) autoJumpCooldown--;
        
        // Player Input
        let moveX = 0;
        if (input.left && inputCooldown.left === 0) moveX -= 1;
        if (input.right && inputCooldown.right === 0) moveX += 1;
        
        // Touch movement - player follows finger position smoothly
        if (isMobile && input.touchActive && state === GameState.PLAYING) {
            const playerCenterX = player.x + player.width / 2;
            const diff = input.touchX - playerCenterX;
            const moveStrength = 0.15;
            player.vx += diff * moveStrength;
            player.vx = Math.max(-MOVE_SPEED, Math.min(MOVE_SPEED, player.vx));
            if (Math.abs(diff) > 10) {
                player.facingRight = diff > 0;
            }
        }
        
        // Auto jump
        if (autoJumpEnabled && player.grounded && autoJumpCooldown === 0) {
            input.jumpPressed = true;
        }
        
        if (moveX !== 0) {
            player.vx += moveX * MOVE_SPEED * 0.3;
            player.facingRight = moveX > 0;
            inputCooldown.left = input.left ? 3 : 0;
            inputCooldown.right = input.right ? 3 : 0;
        }
        
        // Apply friction
        const currentFriction = player.grounded ? FRICTION : AIR_FRICTION;
        player.vx *= currentFriction;
        
        // Gravity
        player.vy += GRAVITY;
        
        // Jump buffer from input
        if (input.jumpPressed) {
            player.jumpBuffer = JUMP_BUFFER_TIME;
            input.jumpPressed = false;
        }
        
        // Auto-jump when holding space (only trigger once per ground)
        const canJump = player.grounded || player.coyoteTime > 0;
        if (input.jumpHeld && canJump && autoJumpCooldown === 0) {
            player.jumpBuffer = JUMP_BUFFER_TIME;
        }
        
        if (player.jumpBuffer > 0 && canJump) {
            player.vy = JUMP_FORCE;
            player.grounded = false;
            player.coyoteTime = 0;
            player.jumpBuffer = 0;
            player.stretch = 1.3;
            player.squash = 0.7;
            spawnJumpEffect(player.x + player.width / 2, player.y + player.height);
            AudioSystem.play('jump');
            autoJumpCooldown = 8;
        }
        
        if (player.jumpBuffer > 0) player.jumpBuffer--;
        if (player.coyoteTime > 0) player.coyoteTime--;
        
        // Move
        player.x += player.vx;
        player.y += player.vy;
        
        // Squash/stretch recovery
        player.squash += (1 - player.squash) * 0.2;
        player.stretch += (1 - player.stretch) * 0.2;
        
        // Trail
        player.trail.unshift({ x: player.x + player.width / 2, y: player.y + player.height / 2 });
        if (player.trail.length > player.maxTrail) player.trail.pop();
        
        // Platform collision
        player.grounded = false;
        
        for (let p of platforms) {
            if (p.removed) continue;
            
            // Check if landing on platform
            if (player.vy >= 0 &&
                player.x + player.width > p.x &&
                player.x < p.x + p.width &&
                player.y + player.height > p.y &&
                player.y + player.height < p.y + p.height + player.vy + 5) {
                
                player.y = p.y - player.height;
                
                if (player.vy > 5) {
                    player.squash = 1.4;
                    player.stretch = 0.6;
                    spawnLandingDust(player.x + player.width / 2, p.y);
                    AudioSystem.play('land');
                }
                
                // Trigger cracked platforms
                if (p.cracked && !p.cracking) {
                    p.cracking = true;
                    p.crackTimer = 0;
                }
                
                // Trigger collapsing platforms
                if (p.type === 'collapsing' && !p.triggered) {
                    p.triggered = true;
                    p.collapseTimer = 0;
                }
                
                player.vy = 0;
                player.grounded = true;
                player.coyoteTime = COYOTE_TIME;
            }
        }
        
        // Trap collision
        for (let t of traps) {
            if (t.removed) continue;
            
            let collision = false;
            let tx = t.x, ty = t.y, tw = t.width, th = t.height;
            
            if (t.type === 'hammer') {
                const cos = Math.cos(t.angle);
                const sin = Math.sin(t.angle);
                tx = t.x - tw / 2;
                ty = t.y;
                collision = rectCollision(player.x, player.y, player.width, player.height, tx, ty, tw, th);
                if (collision) {
                    const hitX = player.x + player.width / 2 - t.x;
                    player.vx += hitX * 0.3;
                    player.vy = -8;
                    screenShake.intensity = 10;
                }
            } else if (t.type === 'swing') {
                const sx = t.x + Math.sin(t.angle) * t.length;
                const sy = t.y + Math.cos(t.angle) * t.length;
                const ballDist = Math.hypot(player.x + player.width / 2 - sx, player.y + player.height / 2 - sy);
                if (ballDist < 25) {
                    collision = true;
                    const angle = Math.atan2(player.y + player.height / 2 - sy, player.x + player.width / 2 - sx);
                    player.vx += Math.cos(angle) * 8;
                    player.vy += Math.sin(angle) * 8 - 5;
                    screenShake.intensity = 8;
                }
            } else if (t.type === 'laser' && t.active) {
                collision = rectCollision(player.x, player.y, player.width, player.height, tx - 2, ty, tw + 4, th);
            } else if (t.type === 'laserGate' && t.active) {
                collision = rectCollision(player.x, player.y, player.width, player.height, tx - 5, ty, tw + 10, th);
            } else if (t.type === 'collapsing' && t.falling) {
                const dist = Math.hypot(player.x + player.width / 2 - (t.x + t.width / 2), player.y + player.height / 2 - (t.y + t.height / 2));
                if (dist < 40 && player.y < t.y) {
                    collision = true;
                }
            } else if (t.type === 'walls') {
                collision = rectCollision(player.x, player.y, player.width, player.height, tx, ty, tw, th);
            } else if (t.type === 'moving' || t.type === 'falling' || t.type === 'ice' || t.type === 'bounce' || t.type === 'fake' || t.type === 'push') {
                collision = rectCollision(player.x, player.y, player.width, player.height, tx, ty, tw, th);
            } else if (t.type === 'wind' || t.type === 'gravity') {
                if (rectCollision(player.x, player.y, player.width, player.height, tx, ty, tw, th)) {
                    if (t.type === 'wind') {
                        player.vx += t.direction * t.strength * 0.1;
                    } else {
                        player.vy += t.strength;
                    }
                }
            }
            
            if (collision && t.type !== 'wind' && t.type !== 'gravity' && t.type !== 'swing') {
                if (t.type === 'bounce') {
                    player.vy = t.bounceForce;
                    player.stretch = 1.4;
                    player.squash = 0.6;
                    screenShake.intensity = 5;
                } else if (t.type === 'push') {
                    player.vx += t.pushDir * 8;
                } else if (t.type === 'moving') {
                    player.vx += t.vx * 0.5;
                    player.x += t.vx;
                } else if (t.type !== 'fake') {
                    die();
                    return;
                }
            }
            
            if (t.type === 'fake' && collision && !t.broken) {
                t.broken = true;
                t.breakTimer = 10;
            }
        }
        
        // Coin collection
        for (let c of coins_arr) {
            if (c.collected) continue;
            const dist = Math.hypot(player.x + player.width / 2 - c.x, player.y + player.height / 2 - c.y);
            if (dist < 30) {
                c.collected = true;
                coinsThisRun++;
                coins++;
                AudioSystem.play('coin');
                for (let i = 0; i < 5; i++) {
                    spawnParticle(c.x, c.y, (Math.random() - 0.5) * 5, -Math.random() * 5, '#fbbf24', 20, 4);
                }
            }
        }
        
        // Update traps
        for (let t of traps) {
            if (t.removed) continue;
            
            switch(t.type) {
                case 'moving':
                    t.x += t.vx;
                    if (t.x < t.minX || t.x > t.maxX) t.vx *= -1;
                    break;
                case 'falling':
                    if (player.grounded) {
                        const dist = Math.hypot(player.x - t.x, player.y + player.height - t.y);
                        if (dist < t.width) t.falling = true;
                    }
                    if (t.falling) {
                        t.vy += 0.5;
                        t.y += t.vy;
                        if (t.y > lastPlatformY + 500) t.removed = true;
                    }
                    break;
                case 'hammer':
                    t.angle += t.speed;
                    break;
                case 'push':
                    t.pushTimer++;
                    if (t.pushTimer > 30) {
                        t.pushDir *= -1;
                        t.pushTimer = 0;
                    }
                    t.x += t.pushDir * 3;
                    break;
                case 'laser':
                    t.timer++;
                    if (t.timer > t.interval) {
                        t.active = !t.active;
                        t.timer = 0;
                    }
                    break;
                case 'fake':
                    if (t.broken && t.breakTimer > 0) {
                        t.breakTimer--;
                        if (t.breakTimer === 0) {
                            t.removed = true;
                            platforms = platforms.filter(p => p !== t);
                        }
                    }
                    break;
                case 'walls':
                    t.y += t.vx;
                    if (t.y < checkpointHeight * 10 - 100 || t.y > checkpointHeight * 10 + H) {
                        t.vx *= -1;
                    }
                    break;
                case 'swing':
                    t.angleVel += Math.sin(t.angle) * 0.001;
                    t.angleVel *= 0.999;
                    t.angle += t.angleVel;
                    break;
                case 'laserGate':
                    t.timer++;
                    if (t.timer > t.interval) {
                        if (!t.warning && !t.active) {
                            t.warning = true;
                            t.timer = 0;
                        } else if (t.warning && t.timer > t.warningTime) {
                            t.warning = false;
                            t.active = true;
                            t.timer = 0;
                        } else if (t.active && t.timer > t.activeTime) {
                            t.active = false;
                            t.timer = 0;
                            t.interval = 90 + Math.random() * 30;
                        }
                    }
                    break;
                case 'collapsing':
                    if (t.triggered && !t.falling) {
                        t.timer++;
                        if (t.timer > t.delay) {
                            t.falling = true;
                            t.vy = 2;
                        }
                    }
                    if (t.falling) {
                        t.vy += 0.5;
                        t.y += t.vy;
                        if (t.y > player.y + H) {
                            t.removed = true;
                        }
                    }
                    break;
            }
        }
        
        // Update cracked platforms
        for (let p of platforms) {
            if (p.cracked && p.cracking && !p.removed) {
                p.crackTimer++;
                if (p.crackTimer > 42) { // ~0.7 seconds at 60fps
                    p.removed = true;
                    for (let i = 0; i < 8; i++) {
                        spawnParticle(
                            p.x + Math.random() * p.width,
                            p.y + p.height / 2,
                            (Math.random() - 0.5) * 4,
                            (Math.random() - 0.5) * 4 - 2,
                            '#8b5cf6',
                            20 + Math.random() * 10,
                            3 + Math.random() * 3
                        );
                    }
                }
            }
        }
        
        // Update collapsing platforms
        for (let p of platforms) {
            if (p.type === 'collapsing' && p.triggered && !p.collapsing) {
                p.collapseTimer++;
                if (p.collapseTimer > 60) { // 1 second shake
                    p.collapsing = true;
                    p.vy = 1;
                }
            }
            if (p.type === 'collapsing' && p.collapsing && !p.removed) {
                p.vy += 0.3;
                p.y += p.vy;
                if (p.y > player.y + H) {
                    p.removed = true;
                }
            }
        }
        
        // Void Wave - rare upward push event (1000m+)
        if (height > 1000 && !voidWaveActive && Math.random() < 0.0001) {
            voidWaveActive = true;
            voidWaveTimer = 30;
            player.vy = -25;
            screenShake.intensity = 15;
            AudioSystem.play('jump');
            for (let i = 0; i < 20; i++) {
                spawnParticle(
                    player.x + player.width / 2,
                    player.y + player.height / 2,
                    (Math.random() - 0.5) * 10,
                    (Math.random() - 0.5) * 10,
                    '#8b5cf6',
                    30,
                    5
                );
            }
        }
        
        if (voidWaveActive) {
            voidWaveTimer--;
            player.vy -= 1.5;
            if (voidWaveTimer <= 0) {
                voidWaveActive = false;
            }
        }
        
        // Wall boundaries
        if (player.x < 0) {
            player.x = 0;
            player.vx *= -0.5;
        }
        if (player.x + player.width > W) {
            player.x = W - player.width;
            player.vx *= -0.5;
        }
        
        // Update height
        const newHeight = Math.floor((H - player.y) / 10);
        if (newHeight > maxHeight) {
            maxHeight = newHeight;
            height = maxHeight;
        }
        
        // Checkpoint
        const newCheckpoint = Math.floor(height / 100);
        if (newCheckpoint > currentCheckpoint) {
            currentCheckpoint = newCheckpoint;
            checkpointHeight = currentCheckpoint * 100;
            showCheckpointFlash();
            AudioSystem.play('checkpoint');
        }
        
        // Death (fell off)
        if (player.y > lastPlatformY + 300) {
            die();
            return;
        }
        
        // Generate more platforms
        while (generatedUpTo > player.y - H) {
            generatedUpTo -= VERTICAL_GAP_MIN + Math.random() * (VERTICAL_GAP_MAX - VERTICAL_GAP_MIN);
            generatePlatform(generatedUpTo);
        }
        
        // Remove old platforms
        platforms = platforms.filter(p => p.y < player.y + H * 2 && !p.removed);
        traps = traps.filter(t => !t.removed && t.y < player.y + H * 2);
        coins_arr = coins_arr.filter(c => !c.collected && c.y < player.y + H * 2);
        
        // Update particles
        for (let p of particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.1;
            p.life--;
        }
        particles = particles.filter(p => p.life > 0);
        
        // Screen shake
        if (screenShake.intensity > 0) {
            screenShake.x = (Math.random() - 0.5) * screenShake.intensity;
            screenShake.y = (Math.random() - 0.5) * screenShake.intensity;
            screenShake.intensity *= 0.9;
        }
        
        // Update UI
        updateUI();
    }
    
    function rectCollision(x1, y1, w1, h1, x2, y2, w2, h2) {
        return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
    }
    
    function die() {
        AudioSystem.play('death');
        screenShake.intensity = 15;
        
        // Death particles
        const deathCount = isMobile ? 10 : 20;
        for (let i = 0; i < deathCount; i++) {
            spawnParticle(
                player.x + player.width / 2,
                player.y + player.height / 2,
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10,
                '#ff6b6b',
                30,
                4 + Math.random() * 4
            );
        }
        
        // Save best
        if (height > bestHeight) {
            bestHeight = height;
            localStorage.setItem('towerchaos_best', bestHeight);
        }
        localStorage.setItem('towerchaos_coins', coins);
        
        state = GameState.GAMEOVER;
        AudioSystem.play('gameover');
        showGameOver();
    }
    
    function showCheckpointFlash() {
        const el = document.getElementById('checkpoint-flash');
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 1000);
    }
    
    function updateUI() {
        document.querySelector('#current-height span').textContent = height;
        document.querySelector('#best-height span').textContent = bestHeight;
        document.getElementById('coins-count').textContent = coins;
    }
    
    function showGameOver() {
        document.getElementById('final-height').textContent = height;
        document.getElementById('final-best').textContent = bestHeight;
        document.getElementById('coins-earned').textContent = coinsThisRun;
        document.getElementById('game-over').classList.add('active');
    }
    
    // Draw
    function draw() {
        ctx.save();
        ctx.translate(screenShake.x, screenShake.y);
        
        renderBackground();
        
        if (state !== GameState.PLAYING) {
            ctx.restore();
            return;
        }
        
        const camY = player.y - H / 2;
        
        ctx.save();
        ctx.translate(0, -camY);
        
        // Platforms
        const currentBiome = getCurrentBiome();
        
        for (let p of platforms) {
            if (p.removed) continue;
            
            let shakeX = 0, shakeY = 0;
            if (p.cracked && p.cracking) {
                shakeX = (Math.random() - 0.5) * 4;
                shakeY = (Math.random() - 0.5) * 2;
            }
            if (p.type === 'collapsing' && p.triggered && !p.collapsing) {
                shakeX = (Math.random() - 0.5) * 6;
                shakeY = (Math.random() - 0.5) * 3;
            }
            
            // Biome-specific platform base
            ctx.fillStyle = p.color || currentBiome.platforms;
            ctx.fillRect(p.x + shakeX, p.y + shakeY, p.width, p.height);
            
            // Biome texture details
            const time = Date.now() / 1000;
            
            // Desert - sand texture
            if (currentBiome.name === 'desert') {
                ctx.fillStyle = currentBiome.accent;
                ctx.globalAlpha = 0.3;
                for (let i = 0; i < p.width / 15; i++) {
                    ctx.fillRect(p.x + shakeX + i * 15 + 5, p.y + shakeY + 5, 8, 3);
                }
                ctx.globalAlpha = 1;
            }
            
            // Jungle - moss and leaves
            if (currentBiome.name === 'jungle') {
                ctx.fillStyle = currentBiome.accent;
                ctx.globalAlpha = 0.4;
                ctx.fillRect(p.x + shakeX, p.y + shakeY + p.height - 6, p.width, 6);
                ctx.globalAlpha = 0.3;
                for (let i = 0; i < 3; i++) {
                    const leafX = p.x + shakeX + p.width * (0.2 + i * 0.3);
                    const leafY = p.y + shakeY - 2 + Math.sin(time * 2 + i) * 2;
                    ctx.beginPath();
                    ctx.ellipse(leafX, leafY, 6, 3, time + i, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.globalAlpha = 1;
            }
            
            // Ice - crystalline shimmer
            if (currentBiome.name === 'ice') {
                ctx.fillStyle = currentBiome.highlight;
                ctx.globalAlpha = 0.5 + Math.sin(time * 3 + p.x * 0.1) * 0.2;
                ctx.beginPath();
                ctx.moveTo(p.x + shakeX + 10, p.y + shakeY);
                ctx.lineTo(p.x + shakeX + 15, p.y + shakeY - 5);
                ctx.lineTo(p.x + shakeX + 20, p.y + shakeY);
                ctx.fill();
                ctx.fillRect(p.x + shakeX + p.width - 20, p.y + shakeY + p.height - 3, 10, 2);
                ctx.globalAlpha = 1;
            }
            
            // Cyber - neon lines
            if (currentBiome.name === 'cyber') {
                ctx.strokeStyle = currentBiome.highlight;
                ctx.lineWidth = 1;
                ctx.globalAlpha = 0.6;
                ctx.beginPath();
                ctx.moveTo(p.x + shakeX + 5, p.y + shakeY + p.height / 2);
                ctx.lineTo(p.x + shakeX + p.width - 5, p.y + shakeY + p.height / 2);
                ctx.stroke();
                
                // Pulsing glow
                const pulse = Math.sin(time * 4 + p.x * 0.05) * 0.3 + 0.7;
                ctx.shadowColor = currentBiome.accent;
                ctx.shadowBlur = 8 * pulse;
                ctx.fillStyle = currentBiome.accent;
                ctx.globalAlpha = pulse * 0.3;
                ctx.fillRect(p.x + shakeX, p.y + shakeY, p.width, p.height);
                ctx.shadowBlur = 0;
                ctx.globalAlpha = 1;
            }
            
            // Void - glitch effect
            if (currentBiome.name === 'void') {
                const glitch = Math.random() > 0.95 ? (Math.random() - 0.5) * 10 : 0;
                ctx.fillStyle = '#1a0a25';
                ctx.globalAlpha = 0.5;
                ctx.fillRect(p.x + shakeX + glitch, p.y + shakeY, p.width, p.height);
                ctx.globalAlpha = 0.4;
                ctx.fillStyle = Math.random() > 0.5 ? '#8b5cf6' : '#00ffff';
                ctx.fillRect(p.x + shakeX + Math.random() * p.width, p.y + shakeY, 3, p.height);
                ctx.globalAlpha = 1;
            }
            
            // Cracked platform cracks
            if (p.cracked) {
                ctx.strokeStyle = '#1a0a2e';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(p.x + shakeX + p.width * 0.3, p.y + shakeY);
                ctx.lineTo(p.x + shakeX + p.width * 0.4, p.y + shakeY + p.height * 0.6);
                ctx.lineTo(p.x + shakeX + p.width * 0.6, p.y + shakeY + p.height);
                ctx.moveTo(p.x + shakeX + p.width * 0.6, p.y + shakeY);
                ctx.lineTo(p.x + shakeX + p.width * 0.5, p.y + shakeY + p.height * 0.5);
                ctx.stroke();
                
                if (p.cracking) {
                    ctx.fillStyle = `rgba(139, 92, 246, ${p.crackTimer / 42 * 0.5})`;
                    ctx.fillRect(p.x + shakeX, p.y + shakeY, p.width, p.height);
                }
            }
            
            // Collapsing platform warning
            if (p.type === 'collapsing' && p.triggered && !p.collapsing) {
                ctx.fillStyle = `rgba(220, 38, 38, ${p.collapseTimer / 60 * 0.4})`;
                ctx.fillRect(p.x + shakeX, p.y + shakeY, p.width, p.height);
            }
            
            // Platform highlight
            ctx.fillStyle = p.highlight || currentBiome.highlight || 'rgba(255,255,255,0.3)';
            ctx.fillRect(p.x + shakeX, p.y + shakeY, p.width, 4);
            
            // Subtle glow for cyber and void
            if (currentBiome.name === 'cyber' || currentBiome.name === 'void') {
                ctx.shadowColor = currentBiome.accent;
                ctx.shadowBlur = 5;
                ctx.fillStyle = 'rgba(255,255,255,0.1)';
                ctx.fillRect(p.x + shakeX, p.y + shakeY, p.width, 2);
                ctx.shadowBlur = 0;
            }
        }
        
        // Traps
        for (let t of traps) {
            if (t.removed) continue;
            
            ctx.fillStyle = t.color;
            
            switch(t.type) {
                case 'moving':
                case 'falling':
                case 'ice':
                case 'fake':
                case 'bounce':
                    ctx.fillRect(t.x, t.y, t.width, t.height);
                    break;
                case 'hammer':
                    ctx.save();
                    ctx.translate(t.x, t.y);
                    ctx.rotate(t.angle);
                    ctx.fillRect(-t.width / 2, 0, t.width, t.height);
                    ctx.fillStyle = '#52525b';
                    ctx.beginPath();
                    ctx.arc(0, 0, 15, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                    break;
                case 'push':
                    ctx.fillRect(t.x, t.y, t.width, t.height);
                    ctx.fillStyle = '#65a30d';
                    ctx.fillRect(t.x + (t.pushDir > 0 ? t.width - 5 : 0), t.y + 5, 5, t.height - 10);
                    break;
                case 'laser':
                    if (t.active) {
                        ctx.shadowColor = t.color;
                        ctx.shadowBlur = 20;
                        ctx.fillRect(t.x, t.y, t.width, t.height);
                        ctx.shadowBlur = 0;
                    } else {
                        ctx.globalAlpha = 0.3;
                        ctx.fillRect(t.x, t.y, t.width, t.height);
                        ctx.globalAlpha = 1;
                    }
                    break;
                case 'wind':
                    ctx.globalAlpha = 0.2;
                    for (let i = 0; i < 5; i++) {
                        const wy = t.y + i * (t.height / 5);
                        ctx.beginPath();
                        ctx.moveTo(t.x, wy);
                        ctx.lineTo(t.x + t.width * t.direction, wy + 20);
                        ctx.lineTo(t.x, wy + 40);
                        ctx.fill();
                    }
                    ctx.globalAlpha = 1;
                    break;
                case 'gravity':
                    ctx.globalAlpha = 0.2;
                    ctx.fillRect(t.x, t.y, t.width, t.height);
                    ctx.globalAlpha = 1;
                    ctx.strokeStyle = t.color;
                    ctx.setLineDash([5, 5]);
                    ctx.strokeRect(t.x, t.y, t.width, t.height);
                    ctx.setLineDash([]);
                    break;
                case 'walls':
                    ctx.fillRect(t.x, t.y, t.width, t.height);
                    ctx.fillStyle = '#991b1b';
                    ctx.fillRect(t.x + (t.vx > 0 ? 0 : t.width - 5), t.y, 5, t.height);
                    break;
                case 'swing':
                    const sx = t.x + Math.sin(t.angle) * t.length;
                    const sy = t.y + Math.cos(t.angle) * t.length;
                    ctx.strokeStyle = '#78716c';
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    ctx.moveTo(t.x, t.y);
                    ctx.lineTo(sx, sy);
                    ctx.stroke();
                    ctx.fillStyle = t.color;
                    ctx.beginPath();
                    ctx.arc(sx, sy, 20, 0, Math.PI * 2);
                    ctx.fill();
                    break;
                case 'laserGate':
                    if (t.warning) {
                        ctx.fillStyle = 'rgba(255, 0, 68, 0.3)';
                        ctx.fillRect(t.x - 10, t.y, t.width + 20, t.height);
                        ctx.fillStyle = '#ff0044';
                        ctx.globalAlpha = 0.5 + Math.sin(Date.now() / 50) * 0.3;
                        ctx.fillRect(t.x, t.y, t.width, t.height);
                        ctx.globalAlpha = 1;
                    } else if (t.active) {
                        ctx.shadowColor = '#ff0044';
                        ctx.shadowBlur = 25;
                        ctx.fillStyle = '#ff0044';
                        ctx.fillRect(t.x, t.y, t.width, t.height);
                        ctx.fillStyle = '#ffffff';
                        ctx.globalAlpha = 0.8;
                        ctx.fillRect(t.x + 1, t.y, 2, t.height);
                        ctx.globalAlpha = 1;
                        ctx.shadowBlur = 0;
                    } else {
                        ctx.globalAlpha = 0.2;
                        ctx.fillStyle = '#ff0044';
                        ctx.fillRect(t.x, t.y, t.width, t.height);
                        ctx.globalAlpha = 1;
                    }
                    break;
                case 'collapsing':
                    if (t.falling) {
                        ctx.fillStyle = t.color;
                        ctx.fillRect(t.x, t.y, t.width, t.height);
                        ctx.fillStyle = '#991b1b';
                        ctx.fillRect(t.x, t.y, t.width, 3);
                    } else {
                        ctx.fillStyle = '#dc2626';
                        ctx.globalAlpha = 0.4;
                        ctx.fillRect(t.x, t.y, t.width, t.height);
                        ctx.globalAlpha = 1;
                    }
                    break;
            }
        }
        
        // Coins
        const time = Date.now() / 1000;
        for (let c of coins_arr) {
            if (c.collected) continue;
            const bob = Math.sin(time * 3 + c.bobOffset) * 5;
            ctx.fillStyle = '#fbbf24';
            ctx.shadowColor = '#fbbf24';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(c.x, c.y + bob, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#fef3c7';
            ctx.beginPath();
            ctx.arc(c.x - 3, c.y + bob - 3, 4, 0, Math.PI * 2);
            ctx.fill();
        }
        
        // Player trail
        const skinData = getSkinData();
        const trailColor = getTrailColor(skinData);
        
        for (let i = 0; i < player.trail.length; i++) {
            const t = player.trail[i];
            const alpha = (1 - i / player.trail.length) * 0.4;
            ctx.globalAlpha = alpha;
            
            if (trailColor === 'rainbow') {
                const hue = (Date.now() / 10 + i * 30) % 360;
                ctx.fillStyle = `hsl(${hue}, 80%, 60%)`;
                ctx.shadowColor = `hsl(${hue}, 80%, 60%)`;
            } else {
                ctx.fillStyle = trailColor;
                ctx.shadowColor = trailColor;
            }
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(t.x, t.y, player.width / 2 * (1 - i / player.trail.length), 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        }
        ctx.globalAlpha = 1;
        
        // Player
        if (state === GameState.PLAYING) {
            const time = Date.now() / 1000;
            renderCharacter(player.x, player.y, player.width, player.height, skinData, time, player.squash, player.stretch, player.facingRight, player.vx);
        }
        
        // Particles
        for (let p of particles) {
            ctx.globalAlpha = p.life / p.maxLife;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (p.life / p.maxLife), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        
        ctx.restore();
        ctx.restore();
    }
    
    function getSkinColor() {
        const skin = SKINS.find(s => s.id === selectedSkin);
        return skin ? skin.color : '#00ffff';
    }

    function getSkinData() {
        return SKINS.find(s => s.id === selectedSkin) || SKINS[0];
    }

    function getTrailColor(skin) {
        const colors = {
            cyan: '#00ffff',
            purple: '#a855f7',
            electric: '#00ccff',
            fire: '#ff6600',
            toxic: '#00ff66',
            stars: '#ff66ff',
            gold: '#ffd700',
            blade: '#ff0044',
            ice: '#88ddff',
            glitch: '#00ff00',
            rainbow: 'rainbow',
            shimmer: '#00ffff',
            tech: '#00ffaa',
            embers: '#ff4400',
            snow: '#aaddff'
        };
        return colors[skin.trail] || '#00ffff';
    }

    function hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : { r: 0, g: 255, b: 255 };
    }

    function renderCharacter(x, y, w, h, skin, time, squash, stretch, facingRight, vx, customCtx) {
        const renderCtx = customCtx || ctx;
        renderCtx.save();
        renderCtx.translate(x + w / 2, y + h / 2);
        renderCtx.scale(squash, stretch);
        renderCtx.translate(-w / 2, -h / 2);
        
        const rgb = hexToRgb(skin.color);
        const acc = hexToRgb(skin.accent);
        const baseColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 1)`;
        const glowColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.5)`;
        const accentColor = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 1)`;

        switch(skin.id) {
            case 'neon':
                renderCtx.shadowColor = '#00ffff';
                renderCtx.shadowBlur = 15;
                renderCtx.fillStyle = '#001a1a';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 18, 6);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(6, 10, w - 12, h - 22, 4);
                renderCtx.fill();
                renderCtx.fillStyle = '#00ffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 12, 8, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2 - 2, 11, 3, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#001a1a';
                renderCtx.beginPath();
                renderCtx.ellipse(w / 2 + (facingRight ? 2 : -2), 20, 4, 6, 0, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.strokeStyle = '#00ffff';
                renderCtx.lineWidth = 1;
                renderCtx.beginPath();
                renderCtx.moveTo(8, h - 8);
                renderCtx.lineTo(8, h - 2);
                renderCtx.moveTo(w - 8, h - 8);
                renderCtx.lineTo(w - 8, h - 2);
                renderCtx.stroke();
                renderCtx.shadowBlur = 0;
                break;

            case 'void':
                renderCtx.shadowColor = '#a855f7';
                renderCtx.shadowBlur = 12;
                renderCtx.fillStyle = '#0a0515';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 6, w - 8, h - 12, 8);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(6, 8, w - 12, h - 16, 6);
                renderCtx.fill();
                renderCtx.fillStyle = accentColor;
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 6, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.globalAlpha = 0.7;
                renderCtx.beginPath();
                renderCtx.arc(w / 2 - 3, 9, 2, 0, Math.PI * 2);
                renderCtx.arc(w / 2 + 3, 9, 2, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.globalAlpha = 1;
                renderCtx.fillStyle = '#0a0515';
                renderCtx.beginPath();
                renderCtx.moveTo(4, 18);
                renderCtx.lineTo(w / 2, h - 4);
                renderCtx.lineTo(w - 4, 18);
                renderCtx.fill();
                renderCtx.shadowBlur = 0;
                break;

            case 'plasma':
                renderCtx.shadowColor = '#00ccff';
                renderCtx.shadowBlur = 20;
                renderCtx.fillStyle = '#001122';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 16, 8);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 20, 6);
                renderCtx.fill();
                const gradient = renderCtx.createLinearGradient(5, 10, w - 5, h - 10);
                gradient.addColorStop(0, '#00ccff');
                gradient.addColorStop(0.5, '#0066ff');
                gradient.addColorStop(1, '#00ccff');
                renderCtx.fillStyle = gradient;
                renderCtx.beginPath();
                renderCtx.roundRect(7, 12, w - 14, h - 24, 4);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 5, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#00ccff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 2, 0, Math.PI * 2);
                renderCtx.fill();
                for (let i = 0; i < 3; i++) {
                    const lx = 8 + i * 6;
                    renderCtx.strokeStyle = '#00ccff';
                    renderCtx.lineWidth = 1;
                    renderCtx.globalAlpha = 0.5;
                    renderCtx.beginPath();
                    renderCtx.moveTo(lx, h - 10);
                    renderCtx.lineTo(lx + Math.sin(time * 10 + i) * 3, h - 4);
                    renderCtx.stroke();
                }
                renderCtx.globalAlpha = 1;
                renderCtx.shadowBlur = 0;
                break;

            case 'inferno':
                renderCtx.shadowColor = '#ff6600';
                renderCtx.shadowBlur = 18;
                renderCtx.fillStyle = '#1a0500';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 16, 6);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 20, 4);
                renderCtx.fill();
                const fireGrad = renderCtx.createLinearGradient(5, h - 10, 5, h);
                fireGrad.addColorStop(0, '#ff3300');
                fireGrad.addColorStop(0.5, '#ff6600');
                fireGrad.addColorStop(1, '#ffcc00');
                renderCtx.fillStyle = fireGrad;
                renderCtx.beginPath();
                renderCtx.moveTo(6, h - 8);
                renderCtx.quadraticCurveTo(w / 2, h - 15 + Math.sin(time * 15) * 3, w - 6, h - 8);
                renderCtx.lineTo(w - 6, h - 4);
                renderCtx.lineTo(6, h - 4);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffcc00';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 12, 6, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2 - 2, 11, 2, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.shadowBlur = 0;
                break;

            case 'toxic':
                renderCtx.shadowColor = '#00ff66';
                renderCtx.shadowBlur = 15;
                renderCtx.fillStyle = '#001a0a';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 16, 8);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 20, 6);
                renderCtx.fill();
                renderCtx.fillStyle = accentColor;
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 11, 7, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2 - 2, 10, 3, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#00ff66';
                renderCtx.globalAlpha = 0.3;
                for (let i = 0; i < 5; i++) {
                    const py = 25 + i * 4;
                    renderCtx.beginPath();
                    renderCtx.arc(w / 2 + Math.sin(time * 5 + i) * 5, py, 2, 0, Math.PI * 2);
                    renderCtx.fill();
                }
                renderCtx.globalAlpha = 1;
                renderCtx.shadowBlur = 0;
                break;

            case 'galaxy':
                renderCtx.shadowColor = '#ff00ff';
                renderCtx.shadowBlur = 15;
                renderCtx.fillStyle = '#0a0015';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 16, 10);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 20, 8);
                renderCtx.fill();
                const galGrad = renderCtx.createRadialGradient(w / 2, 10, 0, w / 2, 10, 15);
                galGrad.addColorStop(0, '#ff00ff');
                galGrad.addColorStop(0.5, '#6600ff');
                galGrad.addColorStop(1, '#001a33');
                renderCtx.fillStyle = galGrad;
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 10, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.globalAlpha = 0.8;
                for (let i = 0; i < 8; i++) {
                    const angle = (time * 2 + i * Math.PI / 4) % (Math.PI * 2);
                    const dist = 5 + i % 3;
                    renderCtx.beginPath();
                    renderCtx.arc(w / 2 + Math.cos(angle) * dist, 10 + Math.sin(angle) * dist, 1, 0, Math.PI * 2);
                    renderCtx.fill();
                }
                renderCtx.globalAlpha = 1;
                renderCtx.fillStyle = '#1a0033';
                renderCtx.beginPath();
                renderCtx.moveTo(6, h - 12);
                renderCtx.quadraticCurveTo(w / 2, h - 6, w - 6, h - 12);
                renderCtx.lineTo(w - 6, h - 4);
                renderCtx.lineTo(6, h - 4);
                renderCtx.fill();
                renderCtx.shadowBlur = 0;
                break;

            case 'gold':
                renderCtx.shadowColor = '#ffd700';
                renderCtx.shadowBlur = 20;
                renderCtx.fillStyle = '#1a1400';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 16, 8);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 20, 6);
                renderCtx.fill();
                const goldGrad = renderCtx.createLinearGradient(5, 10, w - 5, h - 10);
                goldGrad.addColorStop(0, '#ffd700');
                goldGrad.addColorStop(0.3, '#ffaa00');
                goldGrad.addColorStop(0.7, '#ffaa00');
                goldGrad.addColorStop(1, '#ffd700');
                renderCtx.fillStyle = goldGrad;
                renderCtx.beginPath();
                renderCtx.roundRect(7, 12, w - 14, h - 24, 4);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 6, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffd700';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 3, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.strokeStyle = '#ffd700';
                renderCtx.lineWidth = 1;
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 8, 0, Math.PI * 2);
                renderCtx.stroke();
                renderCtx.shadowBlur = 0;
                break;

            case 'ninja':
                renderCtx.shadowColor = '#ff0044';
                renderCtx.shadowBlur = 10;
                renderCtx.fillStyle = '#0a0a0a';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 6, w - 8, h - 12, 4);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 8, w - 10, h - 16, 3);
                renderCtx.fill();
                renderCtx.fillStyle = accentColor;
                renderCtx.beginPath();
                renderCtx.moveTo(w / 2 - 8, 6);
                renderCtx.lineTo(w / 2 - 4, 14);
                renderCtx.lineTo(w / 2, 8);
                renderCtx.lineTo(w / 2 + 4, 14);
                renderCtx.lineTo(w / 2 + 8, 6);
                renderCtx.lineTo(w / 2, 10);
                renderCtx.fill();
                renderCtx.fillStyle = '#ff0044';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 18, 4, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.strokeStyle = '#333';
                renderCtx.lineWidth = 2;
                renderCtx.beginPath();
                renderCtx.moveTo(6, h - 6);
                renderCtx.lineTo(8, h - 2);
                renderCtx.moveTo(w - 6, h - 6);
                renderCtx.lineTo(w - 8, h - 2);
                renderCtx.stroke();
                renderCtx.shadowBlur = 0;
                break;

            case 'frozen':
                renderCtx.shadowColor = '#88ddff';
                renderCtx.shadowBlur = 18;
                renderCtx.fillStyle = '#001a22';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 16, 10);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 20, 8);
                renderCtx.fill();
                const iceGrad = renderCtx.createLinearGradient(5, 10, w - 5, h - 10);
                iceGrad.addColorStop(0, '#88ccff');
                iceGrad.addColorStop(0.5, '#ffffff');
                iceGrad.addColorStop(1, '#88ccff');
                renderCtx.fillStyle = iceGrad;
                renderCtx.beginPath();
                renderCtx.roundRect(6, 12, w - 12, h - 24, 6);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 7, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#0066cc';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 10, 3, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.globalAlpha = 0.3;
                renderCtx.strokeStyle = '#88ddff';
                renderCtx.lineWidth = 1;
                renderCtx.beginPath();
                renderCtx.moveTo(8, h - 8);
                renderCtx.lineTo(8, h - 2);
                renderCtx.moveTo(w - 8, h - 8);
                renderCtx.lineTo(w - 8, h - 2);
                renderCtx.stroke();
                renderCtx.globalAlpha = 1;
                renderCtx.shadowBlur = 0;
                break;

            case 'shadow':
                renderCtx.shadowColor = '#00ff00';
                renderCtx.shadowBlur = 8;
                renderCtx.fillStyle = '#050505';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 14, 4);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 18, 3);
                renderCtx.fill();
                renderCtx.fillStyle = accentColor;
                const glitchOffset = Math.floor(Math.sin(time * 20) * 2);
                renderCtx.beginPath();
                renderCtx.rect(w / 2 - 5 + glitchOffset, 8, 10, 6);
                renderCtx.fill();
                renderCtx.fillStyle = '#00ff00';
                renderCtx.beginPath();
                renderCtx.rect(w / 2 - 2 + glitchOffset, 16, 4, 8);
                renderCtx.fill();
                renderCtx.fillStyle = '#00ff00';
                renderCtx.globalAlpha = 0.5;
                for (let i = 0; i < 4; i++) {
                    renderCtx.fillRect(4 + i * 8, h - 6, 3, 4);
                }
                renderCtx.globalAlpha = 1;
                renderCtx.shadowBlur = 0;
                break;

            case 'mythic':
                renderCtx.shadowColor = '#ff00ff';
                renderCtx.shadowBlur = 25;
                renderCtx.fillStyle = '#0a0015';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 16, 12);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 20, 10);
                renderCtx.fill();
                const rainbowGrad = renderCtx.createConicGradient(time * 2, w / 2, 10);
                rainbowGrad.addColorStop(0, '#ff0000');
                rainbowGrad.addColorStop(0.2, '#ffaa00');
                rainbowGrad.addColorStop(0.4, '#ffff00');
                rainbowGrad.addColorStop(0.6, '#00ff00');
                rainbowGrad.addColorStop(0.8, '#00ffff');
                rainbowGrad.addColorStop(1, '#ff0000');
                renderCtx.fillStyle = rainbowGrad;
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 12, 10, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2 - 2, 11, 3, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.strokeStyle = '#ffffff';
                renderCtx.lineWidth = 1;
                renderCtx.globalAlpha = 0.5;
                renderCtx.beginPath();
                renderCtx.arc(w / 2, h / 2, 12, 0, Math.PI * 2);
                renderCtx.stroke();
                renderCtx.globalAlpha = 1;
                renderCtx.shadowBlur = 0;
                break;

            case 'diamond':
                renderCtx.shadowColor = '#00ffff';
                renderCtx.shadowBlur = 20;
                renderCtx.fillStyle = '#001a1a';
                renderCtx.beginPath();
                renderCtx.moveTo(w / 2, 4);
                renderCtx.lineTo(w - 4, 14);
                renderCtx.lineTo(w - 4, h - 8);
                renderCtx.lineTo(w / 2, h - 2);
                renderCtx.lineTo(4, h - 8);
                renderCtx.lineTo(4, 14);
                renderCtx.closePath();
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.moveTo(w / 2, 6);
                renderCtx.lineTo(w - 6, 14);
                renderCtx.lineTo(w - 6, h - 10);
                renderCtx.lineTo(w / 2, h - 4);
                renderCtx.lineTo(6, h - 10);
                renderCtx.lineTo(6, 14);
                renderCtx.closePath();
                renderCtx.fill();
                const diamGrad = renderCtx.createLinearGradient(w / 2, 6, w / 2, h - 4);
                diamGrad.addColorStop(0, '#ffffff');
                diamGrad.addColorStop(0.5, '#00ffff');
                diamGrad.addColorStop(1, '#ff00ff');
                renderCtx.fillStyle = diamGrad;
                renderCtx.beginPath();
                renderCtx.moveTo(w / 2, 8);
                renderCtx.lineTo(w / 2 + 6, 14);
                renderCtx.lineTo(w / 2, h - 8);
                renderCtx.lineTo(w / 2 - 6, 14);
                renderCtx.closePath();
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 14, 4, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.shadowBlur = 0;
                break;

            case 'stealth':
                renderCtx.shadowColor = '#00ffaa';
                renderCtx.shadowBlur = 12;
                renderCtx.fillStyle = '#0a0a12';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 14, 5);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 18, 4);
                renderCtx.fill();
                renderCtx.fillStyle = accentColor;
                renderCtx.beginPath();
                renderCtx.roundRect(w / 2 - 5, 8, 10, 4, 2);
                renderCtx.fill();
                renderCtx.fillRect(w / 2 - 2, 16, 4, 10);
                renderCtx.fillStyle = '#00ffaa';
                renderCtx.globalAlpha = 0.6;
                renderCtx.fillRect(4, h - 6, 6, 2);
                renderCtx.fillRect(w - 10, h - 6, 6, 2);
                renderCtx.globalAlpha = 1;
                renderCtx.shadowBlur = 0;
                break;

            case 'ember':
                renderCtx.shadowColor = '#ff6600';
                renderCtx.shadowBlur = 15;
                renderCtx.fillStyle = '#1a0800';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 14, 6);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 10, w - 10, h - 18, 4);
                renderCtx.fill();
                const emberGrad = renderCtx.createLinearGradient(5, 10, w - 5, h - 8);
                emberGrad.addColorStop(0, '#ff6600');
                emberGrad.addColorStop(0.5, '#ffcc00');
                emberGrad.addColorStop(1, '#ff3300');
                renderCtx.fillStyle = emberGrad;
                renderCtx.beginPath();
                renderCtx.roundRect(6, 12, w - 12, h - 22, 3);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffcc00';
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 11, 6, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.arc(w / 2 - 1, 10, 2, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.fillStyle = '#ff3300';
                renderCtx.globalAlpha = 0.4;
                for (let i = 0; i < 4; i++) {
                    renderCtx.beginPath();
                    renderCtx.arc(8 + i * 6, h - 6, 2, 0, Math.PI * 2);
                    renderCtx.fill();
                }
                renderCtx.globalAlpha = 1;
                renderCtx.shadowBlur = 0;
                break;

            case 'frost':
                renderCtx.shadowColor = '#aaddff';
                renderCtx.shadowBlur = 15;
                renderCtx.fillStyle = '#0a1a2a';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 6, w - 8, h - 12, 8);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(5, 8, w - 10, h - 16, 6);
                renderCtx.fill();
                renderCtx.fillStyle = '#ffffff';
                renderCtx.beginPath();
                renderCtx.roundRect(6, 10, w - 12, 12, 4);
                renderCtx.fill();
                renderCtx.fillStyle = accentColor;
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 16, 4, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.strokeStyle = '#88ccff';
                renderCtx.lineWidth = 1;
                renderCtx.globalAlpha = 0.4;
                renderCtx.beginPath();
                renderCtx.moveTo(8, h - 8);
                renderCtx.lineTo(8, h - 2);
                renderCtx.moveTo(w - 8, h - 8);
                renderCtx.lineTo(w - 8, h - 2);
                renderCtx.stroke();
                renderCtx.globalAlpha = 1;
                renderCtx.shadowBlur = 0;
                break;

            default:
                renderCtx.shadowColor = '#00ffff';
                renderCtx.shadowBlur = 15;
                renderCtx.fillStyle = '#001a1a';
                renderCtx.beginPath();
                renderCtx.roundRect(4, 8, w - 8, h - 16, 8);
                renderCtx.fill();
                renderCtx.fillStyle = baseColor;
                renderCtx.beginPath();
                renderCtx.roundRect(6, 10, w - 12, h - 20, 6);
                renderCtx.fill();
                renderCtx.fillStyle = accentColor;
                renderCtx.beginPath();
                renderCtx.arc(w / 2, 12, 8, 0, Math.PI * 2);
                renderCtx.fill();
                renderCtx.shadowBlur = 0;
                break;
        }
        
        renderCtx.restore();
    }
    
    // Game Loop
    let lastTime = 0;
    function gameLoop(timestamp) {
        const dt = timestamp - lastTime;
        lastTime = timestamp;
        
        update();
        draw();
        
        requestAnimationFrame(gameLoop);
    }
    
    // Input Handlers
    document.addEventListener('keydown', (e) => {
        if (e.code === 'Space' || e.code === 'ArrowUp') {
            e.preventDefault();
        }
        
        if (state === GameState.PLAYING) {
            if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
                if (!input.left) inputCooldown.left = 5;
                input.left = true;
            }
            if (e.code === 'ArrowRight' || e.code === 'KeyD') {
                if (!input.right) inputCooldown.right = 5;
                input.right = true;
            }
            if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
                if (!input.jumpHeld) {
                    input.jumpPressed = true;
                }
                input.jumpHeld = true;
            }
        }
    });
    
    document.addEventListener('keyup', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
            input.jumpHeld = false;
        }
    });
    
    // Mobile controls - new touch system
    const touchZone = document.getElementById('touch-zone');
    const jumpButton = document.getElementById('jump-button');
    const autoJumpButton = document.getElementById('auto-jump-button');
    
    touchZone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        touchStartX = touch.clientX;
        touchCurrentX = touch.clientX;
        touchActive = true;
        input.touchActive = true;
        input.touchX = touch.clientX;
    });
    
    touchZone.addEventListener('touchmove', (e) => {
        e.preventDefault();
        if (!touchActive) return;
        const touch = e.touches[0];
        touchCurrentX = touch.clientX;
        input.touchX = touch.clientX;
    });
    
    touchZone.addEventListener('touchend', (e) => {
        e.preventDefault();
        touchActive = false;
        input.touchActive = false;
        input.touchX = 0;
    });
    
    touchZone.addEventListener('touchcancel', (e) => {
        touchActive = false;
        input.touchActive = false;
        input.touchX = 0;
    });
    
    jumpButton.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (!input.jumpHeld) {
            input.jumpPressed = true;
        }
        input.jumpHeld = true;
    });
    
    jumpButton.addEventListener('touchend', (e) => {
        e.preventDefault();
        input.jumpHeld = false;
    });
    
    autoJumpButton.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (!autoJumpButtonPressed) {
            autoJumpEnabled = !autoJumpEnabled;
            autoJumpButtonPressed = true;
            if (autoJumpEnabled) {
                autoJumpButton.classList.add('active');
            } else {
                autoJumpButton.classList.remove('active');
            }
        }
    });
    
    autoJumpButton.addEventListener('touchend', (e) => {
        e.preventDefault();
        autoJumpButtonPressed = false;
    });
    
    // UI Buttons
    document.getElementById('play-btn').addEventListener('click', () => {
        AudioSystem.init();
        init();
        state = GameState.PLAYING;
        document.getElementById('main-menu').classList.remove('active');
    });
    
    document.getElementById('retry-btn').addEventListener('click', () => {
        init();
        state = GameState.PLAYING;
        document.getElementById('game-over').classList.remove('active');
    });
    
    document.getElementById('revive-btn').addEventListener('click', () => {
        showRewardedAd(() => {
            currentCheckpoint = Math.floor(checkpointHeight / 100);
            init();
            respawnAtCheckpoint();
            state = GameState.PLAYING;
            document.getElementById('game-over').classList.remove('active');
        });
    });
    
    document.getElementById('menu-btn').addEventListener('click', () => {
        document.getElementById('game-over').classList.remove('active');
        document.getElementById('main-menu').classList.add('active');
        document.getElementById('menu-best').textContent = bestHeight;
        state = GameState.MENU;
    });
    
    document.getElementById('skins-btn').addEventListener('click', () => {
        document.getElementById('main-menu').classList.remove('active');
        document.getElementById('skins-menu').classList.add('active');
        renderSkins();
    });
    
    document.getElementById('back-btn').addEventListener('click', () => {
        document.getElementById('skins-menu').classList.remove('active');
        document.getElementById('main-menu').classList.add('active');
    });
    
    function renderSkins() {
        const grid = document.getElementById('skins-grid');
        grid.innerHTML = '';
        document.getElementById('skins-coins').textContent = coins;
        
        const buyBtn = document.getElementById('buy-btn');
        buyBtn.classList.remove('show');
        selectedSkinInShop = null;
        
        SKINS.forEach(skin => {
            const unlocked = unlockedSkins.includes(skin.id);
            const item = document.createElement('div');
            item.className = 'skin-item' + (selectedSkin === skin.id ? ' selected' : '');
            
            const preview = document.createElement('div');
            preview.className = 'skin-preview';
            
            const previewCanvas = document.createElement('canvas');
            previewCanvas.width = 60;
            previewCanvas.height = 80;
            const pctx = previewCanvas.getContext('2d');
            pctx.scale(2, 2.67);
            pctx.shadowColor = skin.accent;
            pctx.shadowBlur = 8;
            renderCharacter(0, 0, 30, 40, skin, 0, 1, 1, true, 0, pctx);
            
            preview.appendChild(previewCanvas);
            
            const name = document.createElement('div');
            name.className = 'skin-name';
            name.textContent = skin.name + (unlocked ? '' : ' - ' + skin.price);
            
            item.appendChild(preview);
            item.appendChild(name);
            
            item.addEventListener('click', () => {
                if (unlocked) {
                    selectedSkin = skin.id;
                    localStorage.setItem('towerchaos_skin', selectedSkin);
                    renderSkins();
                } else {
                    selectedSkinInShop = skin;
                    document.querySelectorAll('.skin-item').forEach(i => i.classList.remove('selected'));
                    item.classList.add('selected');
                    document.getElementById('buy-price').textContent = skin.price;
                    buyBtn.classList.add('show');
                }
            });
            
            grid.appendChild(item);
        });
    }
    
    document.getElementById('buy-btn').addEventListener('click', () => {
        if (selectedSkinInShop && !unlockedSkins.includes(selectedSkinInShop.id)) {
            if (coins >= selectedSkinInShop.price) {
                coins -= selectedSkinInShop.price;
                unlockedSkins.push(selectedSkinInShop.id);
                localStorage.setItem('towerchaos_coins', coins);
                localStorage.setItem('towerchaos_unlocked', JSON.stringify(unlockedSkins));
                selectedSkin = selectedSkinInShop.id;
                localStorage.setItem('towerchaos_skin', selectedSkin);
                renderSkins();
            }
        }
    });
    
    // Yandex Games Integration Placeholders
    function showRewardedAd(callback) {
        console.log('[Tower Chaos] Show rewarded ad (placeholder)');
        if (callback) callback();
    }
    
    function showFullscreenAd(callback) {
        console.log('[Tower Chaos] Show fullscreen ad (placeholder)');
        if (callback) callback();
    }
    
    function saveBestScore(score) {
        localStorage.setItem('towerchaos_best', score);
    }
    
    function loadBestScore() {
        return parseInt(localStorage.getItem('towerchaos_best') || '0');
    }
    
    // Initialize menu
    document.getElementById('menu-best').textContent = bestHeight;
    
    // Start
    initBackground();
    requestAnimationFrame(gameLoop);
})();
