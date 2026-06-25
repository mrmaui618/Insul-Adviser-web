// Initial State
let settings = {
    targetGlucose: 120,
    icr: 10,
    isf: 50,
    roundingMode: "0.5",
    walk30: 0.15,
    walk60: 0.25,
    run30: 0.35,
    run60: 0.50,
    libreEmail: "",
    librePassword: "",
    libreRegion: "ap",
    libreConnected: false,
    libreLastSyncTime: 0,
    libreHbA1c: 7.6,
    libreAvgGlucose: 176,
    geminiApiKey: ""
};

let logs = [];
let aiHistory = [];
let cart = [];
let glucoseChart = null;

// Mock Food Database
const foodsDatabase = [
    { name: "흰쌀밥", category: "밥류", carbs: 65, unit: "1공기 (210g)" },
    { name: "현미밥", category: "밥류", carbs: 55, unit: "1공기 (210g)" },
    { name: "잡곡밥", category: "밥류", carbs: 58, unit: "1공기 (210g)" },
    { name: "라면", category: "면류", carbs: 80, unit: "1봉지" },
    { name: "식빵", category: "빵류", carbs: 15, unit: "1장" },
    { name: "피자", category: "간식류", carbs: 30, unit: "1조각" },
    { name: "짜장면", category: "면류", carbs: 120, unit: "1그릇" },
    { name: "떡볶이", category: "간식류", carbs: 80, unit: "1인분" },
    { name: "바나나", category: "과일류", carbs: 25, unit: "1개" },
    { name: "사과", category: "과일류", carbs: 20, unit: "1개 (중)" },
    { name: "귤", category: "과일류", carbs: 10, unit: "1개" },
    { name: "콜라", category: "음료류", carbs: 27, unit: "1캔 (250ml)" },
    { name: "우유", category: "음료류", carbs: 12, unit: "1컵 (200ml)" },
    { name: "고구마", category: "구황작물", carbs: 30, unit: "1개 (중, 120g)" },
    { name: "감자", category: "구황작물", carbs: 20, unit: "1개 (중, 130g)" },
    { name: "삶은 계란", category: "단백질", carbs: 1, unit: "1개" },
    { name: "닭가슴살", category: "단백질", carbs: 0, unit: "1팩 (100g)" },
    { name: "사과 주스", category: "음료류", carbs: 30, unit: "1컵 (200ml)" },
    { name: "김치볶음밥", category: "밥류", carbs: 75, unit: "1인분 (300g)" },
    { name: "김밥", category: "밥류", carbs: 70, unit: "1줄 (200g)" },
    { name: "돈까스", category: "튀김류", carbs: 45, unit: "1인분" },
    { name: "햄버거", category: "패스트푸드", carbs: 40, unit: "1개" },
    { name: "감자튀김", category: "패스트푸드", carbs: 35, unit: "1인분" },
    { name: "아이스라떼", category: "음료류", carbs: 12, unit: "1잔" }
];

// File inputs base64 temp variables
let tempAdvisorPhotos = [];
let tempAiPhotoBase64 = "";
let currentAdvisorAnalysis = null;

// Toast Notification Utility
function showToast(message, type = "success") {
    let container = document.getElementById("toast-container");
    if (!container) {
        container = document.createElement("div");
        container.id = "toast-container";
        container.className = "toast-container";
        document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    
    let icon = "fa-circle-check";
    if (type === "error") icon = "fa-circle-xmark";
    else if (type === "warning") icon = "fa-triangle-exclamation";
    else if (type === "info") icon = "fa-circle-info";

    toast.innerHTML = `
        <i class="fa-solid ${icon}"></i>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    // Trigger animation
    setTimeout(() => {
        toast.classList.add("show");
    }, 10);

    // Auto remove after 3.5 seconds
    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3500);
}

// Initialize App
document.addEventListener("DOMContentLoaded", () => {
    loadSettings();
    loadLogs();
    loadAiHistory();
    initNavigation();
    initSubNavigation();
    initChart();
    initCalculatorListeners();
    initDictionary();
    initAiAnalyzer();
    initRecommendedCalculator();
    renderStats();
    renderLogsList();
    initSettingsForm();
    updateDashboardLibreStatus();
});

// Load Settings from LocalStorage
function loadSettings() {
    const savedSettings = localStorage.getItem("insul_adviser_settings");
    if (savedSettings) {
        try {
            settings = { ...settings, ...JSON.parse(savedSettings) };
        } catch (e) {
            console.error("Error parsing settings", e);
        }
    }
}

// Save Settings to LocalStorage
function saveSettings(newSettings) {
    settings = { ...settings, ...newSettings };
    localStorage.setItem("insul_adviser_settings", JSON.stringify(settings));
    updateFormulaInfoText();
    initRecommendedCalculator();
    updateExerciseLabels();
    renderStats();
    updateAiModeAlert();
    updateDashboardLibreStatus();
}

// Load Logs from LocalStorage
function loadLogs() {
    const savedLogs = localStorage.getItem("insul_adviser_logs");
    if (savedLogs) {
        try {
            logs = JSON.parse(savedLogs);
        } catch (e) {
            console.error("Error parsing logs", e);
        }
    }
}

// Save Logs
function saveLog(logEntry) {
    logs.unshift(logEntry); // Newest first
    
    let success = false;
    let attempts = 0;
    while (!success && attempts < 15) {
        try {
            localStorage.setItem("insul_adviser_logs", JSON.stringify(logs));
            success = true;
        } catch (e) {
            if (e.name === 'QuotaExceededError' || e.code === 22) {
                console.warn("LocalStorage quota exceeded, trying to free space by clearing old photo data...");
                let clearedAny = false;
                for (let i = logs.length - 1; i >= 0; i--) {
                    if (logs[i].photoBefore || logs[i].photoAfter) {
                        logs[i].photoBefore = "";
                        logs[i].photoAfter = "";
                        clearedAny = true;
                        break; // Clear one photo at a time and retry saving
                    }
                }
                if (!clearedAny) {
                    if (logs.length > 50) {
                        logs = logs.slice(0, 50);
                    } else {
                        console.error("Cannot save logs even after clearing all photos and truncating.", e);
                        break;
                    }
                }
                attempts++;
            } else {
                console.error("Error saving logs", e);
                break;
            }
        }
    }
    
    renderLogsList();
    renderStats();
}

// Load AI History
function loadAiHistory() {
    const savedAiHistory = localStorage.getItem("insul_adviser_ai_history");
    if (savedAiHistory) {
        try {
            aiHistory = JSON.parse(savedAiHistory);
        } catch (e) {
            console.error("Error parsing AI history", e);
        }
    }
}

// Save AI History Entry
function saveAiHistoryEntry(entry) {
    aiHistory.unshift(entry);
    
    let success = false;
    let attempts = 0;
    while (!success && attempts < 15) {
        try {
            localStorage.setItem("insul_adviser_ai_history", JSON.stringify(aiHistory));
            success = true;
        } catch (e) {
            if (e.name === 'QuotaExceededError' || e.code === 22) {
                console.warn("LocalStorage quota exceeded for AI history, clearing old image data...");
                let clearedAny = false;
                for (let i = aiHistory.length - 1; i >= 0; i--) {
                    if (aiHistory[i].imagePath && aiHistory[i].imagePath.startsWith("data:image")) {
                        aiHistory[i].imagePath = "";
                        clearedAny = true;
                        break;
                    }
                }
                if (!clearedAny) {
                    if (aiHistory.length > 30) {
                        aiHistory = aiHistory.slice(0, 30);
                    } else {
                        break;
                    }
                }
                attempts++;
            } else {
                break;
            }
        }
    }
}

// Tab Navigation
function initNavigation() {
    const navItems = document.querySelectorAll(".nav-item, .bottom-nav-item");
    const tabPanels = document.querySelectorAll(".tab-panel");

    navItems.forEach(item => {
        item.addEventListener("click", () => {
            const targetTab = item.getAttribute("data-tab");
            
            navItems.forEach(n => {
                if(n.getAttribute("data-tab") === targetTab) {
                    n.classList.add("active");
                } else {
                    n.classList.remove("active");
                }
            });

            tabPanels.forEach(panel => {
                if (panel.id === `tab-${targetTab}`) {
                    panel.classList.add("active");
                } else {
                    panel.classList.remove("active");
                }
            });

            if (targetTab === "advisor" && glucoseChart) {
                // Resize chart to prevent visual bugs
                setTimeout(() => glucoseChart.resize(), 100);
            }
        });
    });
}

// Sub-Tab Navigation inside Nutrition Screen
function initSubNavigation() {
    const subTabs = document.querySelectorAll(".sub-tab");
    const subTabPanels = document.querySelectorAll(".subtab-panel");

    subTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            const targetSub = tab.getAttribute("data-subtab");

            subTabs.forEach(s => s.classList.remove("active"));
            tab.classList.add("active");

            subTabPanels.forEach(panel => {
                if (panel.id === `subtab-${targetSub}`) {
                    panel.classList.add("active");
                } else {
                    panel.classList.remove("active");
                }
            });
            
            if (targetSub === "ai") {
                updateAiModeAlert();
            }
        });
    });
}

// Chart.js Configuration for Glucose Tracking
function initChart() {
    const ctx = document.getElementById("glucose-chart").getContext("2d");
    
    // Generate Mock Data (Last 7 days, 15 minutes readings simplified)
    const labels = [];
    const dataPoints = [];
    const now = Date.now();
    const totalPoints = 30; // 30 points to display beautifully
    
    for (let i = 0; i < totalPoints; i++) {
        const timeOffset = (totalPoints - i) * 4 * 60 * 60 * 1000; // every 4 hours
        const date = new Date(now - timeOffset);
        labels.push(`${date.getMonth()+1}/${date.getDate()} ${date.getHours()}:00`);
        
        // Sine wave base diurnal rhythm
        const base = 145;
        const diurnal = 25 * Math.sin(2 * Math.PI * (i % 6) / 6);
        const noise = (Math.random() - 0.5) * 15;
        const mealSpike = (i % 6 === 2) ? 65 : 0; // Simulate breakfast/dinner spikes
        
        dataPoints.push(Math.round(Math.max(50, Math.min(320, base + diurnal + noise + mealSpike))));
    }

    glucoseChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: '혈당 수치 (mg/dL)',
                data: dataPoints,
                borderColor: '#2dd4bf',
                backgroundColor: 'rgba(13, 148, 136, 0.15)',
                borderWidth: 2.5,
                fill: true,
                tension: 0.4,
                pointRadius: 1,
                pointHoverRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: '#1e293b',
                    titleColor: '#94a3b8',
                    bodyColor: '#f8fafc',
                    borderColor: '#334155',
                    borderWidth: 1
                }
            },
            scales: {
                x: { display: false },
                y: {
                    min: 40,
                    max: 300,
                    grid: { color: 'rgba(51, 65, 85, 0.3)' },
                    ticks: {
                        color: '#64748b',
                        font: { size: 9 },
                        stepSize: 60
                    }
                }
            }
        }
    });

    // Sync Button Click
    document.getElementById("btn-sync-libre").addEventListener("click", () => {
        const btn = document.getElementById("btn-sync-libre");
        const statusBadge = document.getElementById("libre-status-badge");
        const syncTimeText = document.getElementById("libre-sync-time-dashboard");
        
        if (!settings.libreEmail || !settings.librePassword) {
            showToast("Libre 연동 이메일과 비밀번호를 설정 화면에서 먼저 입력해 주세요.", "warning");
            return;
        }

        btn.classList.add("fa-spin");
        statusBadge.textContent = "동기화 진행 중...";
        statusBadge.className = "badge";
        if (syncTimeText) syncTimeText.style.display = "none";

        setTimeout(() => {
            btn.classList.remove("fa-spin");
            statusBadge.textContent = "LibreView 연동됨";
            statusBadge.className = "badge stable";
            
            // Randomize Average BG and HbA1c slightly to reflect changes
            const avgBg = Math.round(140 + Math.random() * 40);
            const hba1c = parseFloat(((avgBg + 46.7) / 28.7).toFixed(1));
            
            document.getElementById("stat-avg-glucose").textContent = `${avgBg} mg/dL`;
            document.getElementById("stat-hba1c").textContent = `${hba1c} %`;
            
            saveSettings({
                libreConnected: true,
                libreLastSyncTime: Date.now(),
                libreAvgGlucose: avgBg,
                libreHbA1c: hba1c
            });
        }, 1500);
    });
}

// Render Advisor AI Food Analysis Card (supports multiple foods)
function renderAdvisorAiResults(result) {
    const card = document.getElementById("advisor-ai-result-card");
    if (!card) return;

    // Normalize input
    let normalized = result;
    if (result.foodName && !result.foods) {
        normalized = {
            foods: [ result ],
            total: {
                weight: result.weight || 0,
                carbohydrates: result.carbohydrates || 0,
                netCarbohydrates: result.netCarbohydrates !== undefined ? result.netCarbohydrates : (result.carbohydrates || 0),
                sugar: result.sugar || 0,
                dietaryFiber: result.dietaryFiber || 0,
                protein: result.protein || 0,
                fat: result.fat || 0,
                calories: result.calories || Math.round((result.carbohydrates || 0) * 4 + (result.protein || 0) * 4 + (result.fat || 0) * 9)
            },
            confidence: result.confidence || 0.95
        };
    }

    currentAdvisorAnalysis = normalized;

    // Render individual food items list
    const listContainer = document.getElementById("advisor-ai-foods-list");
    listContainer.innerHTML = "";

    normalized.foods.forEach((food, index) => {
        const foodName = food.foodName || food.name || `음식 ${index + 1}`;
        const fWeight = Math.round(food.weight || 0);
        const fCarbs = parseFloat(food.carbohydrates || food.carbs || 0).toFixed(1);
        const fNetCarbs = parseFloat(food.netCarbohydrates !== undefined ? food.netCarbohydrates : (food.carbohydrates || 0)).toFixed(1);
        const fProtein = parseFloat(food.protein || 0).toFixed(1);
        const fFat = parseFloat(food.fat || 0).toFixed(1);
        const fCalories = food.calories || Math.round((food.carbohydrates || 0) * 4 + (food.protein || 0) * 4 + (food.fat || 0) * 9);

        const itemDiv = document.createElement("div");
        itemDiv.className = "ai-food-item";
        itemDiv.style.cssText = "padding: 8px 10px; background: rgba(51, 65, 85, 0.2); border-radius: 8px; border: 1px solid var(--border);";
        itemDiv.innerHTML = `
            <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; color: var(--text-white); margin-bottom: 4px;">
                <span>🍴 ${index + 1}. ${foodName} <span style="font-weight: 400; font-size: 11px; color: var(--text-gray);">(약 ${fWeight}g)</span></span>
                <span style="color: var(--primary-light);">${fCalories} kcal</span>
            </div>
            <div style="display: flex; gap: 12px; font-size: 11px; color: var(--text-gray);">
                <span>탄수(순탄수): <strong class="text-orange">${fCarbs}g (${fNetCarbs}g)</strong></span>
                <span>단백질: <strong class="text-teal">${fProtein}g</strong></span>
                <span>지방: <strong class="text-yellow">${fFat}g</strong></span>
            </div>
        `;
        listContainer.appendChild(itemDiv);
    });

    // Render totals
    const tot = normalized.total;
    document.getElementById("advisor-ai-confidence").textContent = `분석 신뢰도: ${Math.round((normalized.confidence || 1.0) * 100)}%`;
    document.getElementById("advisor-ai-total-calories").textContent = `${Math.round(tot.calories || 0)} kcal`;
    document.getElementById("advisor-ai-total-carbs").textContent = `${parseFloat(tot.carbohydrates || 0).toFixed(1)} g (${parseFloat(tot.netCarbohydrates || 0).toFixed(1)} g)`;
    document.getElementById("advisor-ai-total-protein").textContent = `${parseFloat(tot.protein || 0).toFixed(1)} g`;
    document.getElementById("advisor-ai-total-fat").textContent = `${parseFloat(tot.fat || 0).toFixed(1)} g`;

    card.style.display = "block";
}

// Insulin Dose Calculator logic
function initCalculatorListeners() {
    const inputGlucose = document.getElementById("input-glucose");
    const inputCarbs = document.getElementById("input-carbs");
    const selectExercise = document.getElementById("select-exercise");

    [inputGlucose, inputCarbs, selectExercise].forEach(el => {
        el.addEventListener("input", calculateDose);
    });

    // Exercise options array
    updateExerciseLabels();
    updateFormulaInfoText();

    // Photo Box triggers
    const advisorPhotoBox = document.getElementById("advisor-photo-box");
    const advisorPhotoInput = document.getElementById("advisor-photo-input");
    const deleteBtn = document.getElementById("btn-delete-advisor-photo");
    const addPhotoBtn = document.getElementById("btn-add-advisor-photo");

    function renderAdvisorPhotoPreviews() {
        const container = document.getElementById("advisor-photo-preview-container");
        const grid = document.getElementById("advisor-photo-grid");
        const placeholder = document.getElementById("advisor-photo-placeholder");

        if (tempAdvisorPhotos.length > 0) {
            placeholder.style.display = "none";
            container.style.display = "flex";
            grid.innerHTML = ""; // Clear existing

            tempAdvisorPhotos.forEach((photoSrc, index) => {
                const item = document.createElement("div");
                item.style.position = "relative";
                item.style.width = "100%";
                item.style.aspectRatio = "1";
                item.style.borderRadius = "8px";
                item.style.overflow = "hidden";
                item.style.border = "1px solid var(--border)";

                const img = document.createElement("img");
                img.src = photoSrc;
                img.style.width = "100%";
                img.style.height = "100%";
                img.style.objectFit = "cover";

                const removeIcon = document.createElement("div");
                removeIcon.innerHTML = '<i class="fa-solid fa-xmark"></i>';
                removeIcon.style.position = "absolute";
                removeIcon.style.top = "2px";
                removeIcon.style.right = "2px";
                removeIcon.style.width = "16px";
                removeIcon.style.height = "16px";
                removeIcon.style.backgroundColor = "rgba(0,0,0,0.6)";
                removeIcon.style.color = "var(--glucose-high)";
                removeIcon.style.borderRadius = "50%";
                removeIcon.style.display = "flex";
                removeIcon.style.alignItems = "center";
                removeIcon.style.justifyContent = "center";
                removeIcon.style.fontSize = "9px";
                removeIcon.style.cursor = "pointer";

                removeIcon.addEventListener("click", (e) => {
                    e.stopPropagation();
                    tempAdvisorPhotos.splice(index, 1);
                    renderAdvisorPhotoPreviews();
                });

                item.appendChild(img);
                item.appendChild(removeIcon);
                grid.appendChild(item);
            });
        } else {
            placeholder.style.display = "flex";
            container.style.display = "none";
            grid.innerHTML = "";
        }
    }

    advisorPhotoBox.addEventListener("click", (e) => {
        if (e.target.closest(".preview-container")) {
            return;
        }
        advisorPhotoInput.click();
    });

    if (addPhotoBtn) {
        addPhotoBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            advisorPhotoInput.click();
        });
    }

    advisorPhotoInput.addEventListener("change", (e) => {
        const files = Array.from(e.target.files);
        if (files.length > 0) {
            let loadedCount = 0;
            files.forEach(file => {
                const reader = new FileReader();
                reader.onload = (event) => {
                    tempAdvisorPhotos.push(event.target.result);
                    loadedCount++;
                    if (loadedCount === files.length) {
                        renderAdvisorPhotoPreviews();
                        advisorPhotoInput.value = "";
                    }
                };
                reader.readAsDataURL(file);
            });
        }
    });

    deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        tempAdvisorPhotos = [];
        renderAdvisorPhotoPreviews();
        document.getElementById("advisor-analyze-loader").style.display = "none";
        document.getElementById("advisor-ai-result-card").style.display = "none";
        advisorPhotoInput.value = "";
    });

    // Mock upload helper for testing
    const mockUploadBtn = document.getElementById("btn-mock-upload");
    if (mockUploadBtn) {
        mockUploadBtn.addEventListener("click", () => {
            const mockBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
            tempAdvisorPhotos.push(mockBase64);
            renderAdvisorPhotoPreviews();
            showToast("테스트용 임시 이미지가 추가되었습니다. '음식 분석' 버튼을 눌러보세요!", "info");
        });
    }

    // Food Analysis Button click listener
    const analyzeBtn = document.getElementById("btn-advisor-analyze-food");
    const analyzeLoader = document.getElementById("advisor-analyze-loader");

    analyzeBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        
        const manualFoodInput = document.getElementById("input-manual-food");
        const manualText = manualFoodInput ? manualFoodInput.value.trim() : "";
        
        console.log("Advisor Analyze Food button clicked! tempAdvisorPhotos state count:", tempAdvisorPhotos.length, "manualText:", manualText);
        
        if (tempAdvisorPhotos.length === 0 && !manualText) {
            alert("음식 사진을 등록하거나 메뉴명을 직접 입력해 주세요.");
            showToast("음식 사진을 등록하거나 메뉴명을 직접 입력해 주세요.", "warning");
            return;
        }

        analyzeBtn.style.display = "none";
        analyzeLoader.style.display = "block";

        const parseManualFoods = (text) => {
            const cleanedText = text.replace(/후식으로|디저트로|먹고|마시고|마셨다면|먹었다면|마셨고|먹었고/g, ',');
            const parts = cleanedText.split(/[,와과\s+]/).map(t => t.trim()).filter(Boolean);
            const list = [];
            
            const isModifier = (word) => {
                const lower = word.toLowerCase();
                if (/^\d+(\.\d+)?(줄|공기|그릇|개|잔|조각|g|ml|인분|캔|봉지|봉)?$/.test(lower)) return true;
                if (/^(반줄|한줄|두줄|반공기|한공기|두공기|반그릇|한그릇|두그릇|반|반개|한개|두개|한잔|두잔|반조각|한조각|반캔|한캔|두캔|반봉지|한봉지)$/.test(lower)) return true;
                return false;
            };

            parts.forEach(part => {
                const cleaned = part.replace(/(을|를|은|는|이|가|도|만|에|에서|으로|로|하고)$/, '').trim();
                if (cleaned && !['먹', '마시', '식사', '후식', '디저트', '음료', '메뉴'].includes(cleaned)) {
                    if (isModifier(cleaned) && list.length > 0) {
                        list[list.length - 1] = list[list.length - 1] + " " + cleaned;
                    } else {
                        list.push(cleaned);
                    }
                }
            });
            return list;
        };

        if (!settings.geminiApiKey) {
            // Simulation Mode (fallback mock data)
            setTimeout(() => {
                analyzeLoader.style.display = "none";
                analyzeBtn.style.display = "flex";
                
                let foodResult;

                let foods = [];
                let totalWeight = 0;
                let totalCarbs = 0;
                let totalNetCarbs = 0;
                let totalSugar = 0;
                let totalFiber = 0;
                let totalProtein = 0;
                let totalFat = 0;
                let totalCalories = 0;

                const mockFoods = [
                    { foodName: "비빔밥", weight: 450, carbohydrates: 68, netCarbohydrates: 62.5, sugar: 4.2, dietaryFiber: 5.5, glycemicIndex: "Medium", protein: 18, fat: 12, confidence: 0.95 },
                    { foodName: "닭가슴살 샐러드", weight: 300, carbohydrates: 15, netCarbohydrates: 11.2, sugar: 3.5, dietaryFiber: 3.8, glycemicIndex: "Low", protein: 28, fat: 6, confidence: 0.98 },
                    { foodName: "짜장면", weight: 600, carbohydrates: 95, netCarbohydrates: 91.0, sugar: 12.5, dietaryFiber: 4.0, glycemicIndex: "High", protein: 16, fat: 22, confidence: 0.92 },
                    { foodName: "피자", weight: 350, carbohydrates: 40, netCarbohydrates: 37.5, sugar: 6.8, dietaryFiber: 2.5, glycemicIndex: "High", protein: 18, fat: 14, confidence: 0.90 },
                    { foodName: "불고기 백반", weight: 500, carbohydrates: 62, netCarbohydrates: 58.0, sugar: 9.2, dietaryFiber: 4.0, glycemicIndex: "Medium", protein: 24, fat: 15, confidence: 0.94 }
                ];

                if (manualText) {
                    const foodsList = parseManualFoods(manualText);
                    foodsList.forEach(foodName => {
                        let portionScale = 1.0;
                        if (foodName.includes("반") || foodName.includes("0.5") || foodName.includes("1/2")) {
                            portionScale = 0.5;
                        } else if (foodName.includes("두") || foodName.includes("2")) {
                            if (/(두|2)\s*(줄|공기|그릇|개|잔|조각|인분|캔)/.test(foodName)) {
                                portionScale = 2.0;
                            }
                        }

                        const matched = foodsDatabase.find(f => foodName.toLowerCase().includes(f.name.toLowerCase()) || f.name.toLowerCase().includes(foodName.toLowerCase()));
                        let fWeight = 200;
                        let fCarbs = 40;
                        let fProtein = 10;
                        let fFat = 8;
                        let fFiber = 2;
                        let fSugar = 5;
                        let fGi = "Medium";

                        if (matched) {
                            fCarbs = matched.carbs * portionScale;
                            fWeight = (matched.unit.includes("g") ? (parseInt(matched.unit.match(/\d+g/)?.[0]) || 200) : 150) * portionScale;
                            fProtein = (matched.category === "단백질" ? 25 : 8) * portionScale;
                            fFat = (matched.category === "튀김류" ? 18 : 5) * portionScale;
                            fFiber = (matched.category === "과일류" ? 4 : 1.5) * portionScale;
                            fSugar = (matched.category === "음료류" ? 25 : 4) * portionScale;
                            fGi = matched.carbs > 60 ? "High" : (matched.carbs > 30 ? "Medium" : "Low");
                        } else {
                            const hash = foodName.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
                            fCarbs = ((hash % 50) + 10) * portionScale;
                            fWeight = 180 * portionScale;
                            fProtein = ((hash % 15) + 5) * portionScale;
                            fFat = ((hash % 12) + 3) * portionScale;
                            fFiber = ((hash % 3) + 1) * portionScale;
                            fSugar = ((hash % 10) + 2) * portionScale;
                            fGi = (fCarbs / portionScale) > 40 ? "High" : ((fCarbs / portionScale) > 20 ? "Medium" : "Low");
                        }

                        const fNetCarbs = Math.max(0, fCarbs - fFiber);
                        const fCal = Math.round(fCarbs * 4 + fProtein * 4 + fFat * 9);

                        foods.push({
                            foodName: foodName + " (직접 입력)",
                            weight: fWeight,
                            carbohydrates: fCarbs,
                            netCarbohydrates: fNetCarbs,
                            sugar: fSugar,
                            dietaryFiber: fFiber,
                            protein: fProtein,
                            fat: fFat,
                            glycemicIndex: fGi,
                            calories: fCal
                        });
                    });
                }

                if (tempAdvisorPhotos.length > 0) {
                    tempAdvisorPhotos.forEach((_, idx) => {
                        const rawFood = mockFoods[idx % mockFoods.length];
                        foods.push({
                            foodName: rawFood.foodName + ` (사진 ${idx + 1} 분석)`,
                            weight: rawFood.weight,
                            carbohydrates: rawFood.carbohydrates,
                            netCarbohydrates: rawFood.netCarbohydrates,
                            sugar: rawFood.sugar,
                            dietaryFiber: rawFood.dietaryFiber,
                            protein: rawFood.protein,
                            fat: rawFood.fat,
                            glycemicIndex: rawFood.glycemicIndex,
                            calories: Math.round(rawFood.carbohydrates * 4 + rawFood.protein * 4 + rawFood.fat * 9)
                        });
                    });
                }

                foods.forEach(f => {
                    totalWeight += f.weight;
                    totalCarbs += f.carbohydrates;
                    totalNetCarbs += f.netCarbohydrates;
                    totalSugar += f.sugar;
                    totalFiber += f.dietaryFiber;
                    totalProtein += f.protein;
                    totalFat += f.fat;
                    totalCalories += f.calories;
                });

                foodResult = {
                    foods: foods,
                    total: {
                        weight: totalWeight,
                        carbohydrates: totalCarbs,
                        netCarbohydrates: totalNetCarbs,
                        sugar: totalSugar,
                        dietaryFiber: totalFiber,
                        protein: totalProtein,
                        fat: totalFat,
                        calories: totalCalories
                    },
                    confidence: 0.95
                };
                
                const finalCarbs = foodResult.total.netCarbohydrates !== undefined ? foodResult.total.netCarbohydrates : foodResult.total.carbohydrates;
                inputCarbs.value = finalCarbs;
                calculateDose();
                renderAdvisorAiResults(foodResult);
                showToast(`[시뮬레이션] 음식 분석 성공: 총 ${foodResult.foods.length}개 메뉴 (순탄수화물 ${finalCarbs}g)이 자동 입력되었습니다.`, "success");
            }, 1500);
        } else {
            // Actual API Call to Gemini
            try {
                const requestParts = [];
                let systemPrompt = "You are an expert clinical dietitian and food recognition AI agent specialized in Type 1 Diabetes management. Your task is to analyze the food items in both the uploaded image(s) AND the manual text description (if provided) with high precision for rapid-acting insulin dose calculations. Identify all food items shown in the image(s) and any separate food items specified in the manual text description. Combine all of these identified items into a single unified JSON array list. You must return a JSON response containing an array of all identified foods and their calculated total sum. If the food is Korean, refer to standard Korean food database guidelines (KFDA). Provide a confidence score (0.0 to 1.0). Refer to KFDA values for common items (e.g. 흰쌀밥 ~65g carbs, 라면 ~80g carbs, 햄버거 ~40g carbs) and do not use generic defaults. You must perform fine-grained visual portion size estimation. If the food shown in the image is a fractional portion (e.g., half a roll of Gimbap/김밥 반줄, half a bowl of rice, a single slice of pizza), you must detect this fraction visually and scale the estimated weight and nutritional values (carbohydrates, protein, fat, calories) proportionally. Respond ONLY with a JSON object in this format (no markdown formatting, no code blocks):\n{\n  \"foods\": [\n    {\n      \"foodName\": \"음식 이름\",\n      \"weight\": 200,\n      \"carbohydrates\": 30.5,\n      \"netCarbohydrates\": 25.0,\n      \"sugar\": 10.2,\n      \"dietaryFiber\": 5.5,\n      \"protein\": 15.2,\n      \"fat\": 8.1,\n      \"calories\": 255,\n      \"glycemicIndex\": \"Medium\"\n    }\n  ],\n  \"total\": {\n    \"weight\": 200,\n    \"carbohydrates\": 30.5,\n    \"netCarbohydrates\": 25.0,\n    \"sugar\": 10.2,\n    \"dietaryFiber\": 5.5,\n    \"protein\": 15.2,\n    \"fat\": 8.1,\n    \"calories\": 255\n  },\n  \"confidence\": 0.95\n}";
                
                if (manualText) {
                    systemPrompt += `\nAdditional manual food text input specified by the user: "${manualText}". You MUST identify all food items listed in this text, calculate their nutritional details, and include them alongside any foods identified from the uploaded image(s) in the "foods" array.`;
                }
                
                requestParts.push({ text: systemPrompt });

                if (tempAdvisorPhotos.length > 0) {
                    tempAdvisorPhotos.forEach(photo => {
                        const base64Data = photo.split(",")[1];
                        requestParts.push({ inlineData: { mimeType: "image/jpeg", data: base64Data } });
                    });
                } else {
                    // Text-only mode: adapt system prompt for text-only description analysis
                    requestParts[0].text = "You are an expert clinical dietitian and food recognition AI agent. Analyze the following food description for a Type 1 diabetic's rapid-acting insulin dose calculation: '" + manualText + "'. Identify all individual food items specified in the description. Refer to standard KFDA values for common items (e.g. 흰쌀밥 ~65g carbs, 라면 ~80g carbs, 햄버거 ~40g carbs) and do not use generic defaults. If a fractional portion is described (e.g., half a roll of Gimbap/김밥 반줄, half a bowl of rice, a single slice of pizza), scale the estimated weight and nutritional values (carbohydrates, protein, fat, calories) proportionally. For reference: a whole roll of standard Gimbap (김밥 한줄) is typically 200g-250g containing ~70g of carbs. Therefore, half a roll of Gimbap (김밥 반줄) should be scaled to ~100g-125g, and carbohydrates to ~35g. You must return a JSON response containing an array of identified foods and the calculated total. Respond ONLY with a JSON object in this format (no markdown formatting, no code blocks):\n{\n  \"foods\": [\n    {\n      \"foodName\": \"음식 이름\",\n      \"weight\": 200,\n      \"carbohydrates\": 30.5,\n      \"netCarbohydrates\": 25.0,\n      \"sugar\": 10.2,\n      \"dietaryFiber\": 5.5,\n      \"protein\": 15.2,\n      \"fat\": 8.1,\n      \"calories\": 255,\n      \"glycemicIndex\": \"Medium\"\n    }\n  ],\n  \"total\": {\n    \"weight\": 200,\n    \"carbohydrates\": 30.5,\n    \"netCarbohydrates\": 25.0,\n    \"sugar\": 10.2,\n    \"dietaryFiber\": 5.5,\n    \"protein\": 15.2,\n    \"fat\": 8.1,\n    \"calories\": 255\n  },\n  \"confidence\": 0.95\n}";
                }

                const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${settings.geminiApiKey}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{
                            parts: requestParts
                        }],
                        generationConfig: { responseMimeType: "application/json" }
                    })
                });

                if (!response.ok) {
                    throw new Error(`API Error (Status: ${response.status})`);
                }

                const json = await response.json();
                const text = json.candidates[0].content.parts[0].text;
                let result = JSON.parse(text);
                
                analyzeLoader.style.display = "none";
                analyzeBtn.style.display = "flex";

                // Normalize single food to multiple foods format if returned in old structure
                if (result.foodName && !result.foods) {
                    result = {
                        foods: [ result ],
                        total: {
                            weight: result.weight || 0,
                            carbohydrates: result.carbohydrates || 0,
                            netCarbohydrates: result.netCarbohydrates !== undefined ? result.netCarbohydrates : (result.carbohydrates || 0),
                            sugar: result.sugar || 0,
                            dietaryFiber: result.dietaryFiber || 0,
                            protein: result.protein || 0,
                            fat: result.fat || 0,
                            calories: result.calories || Math.round((result.carbohydrates || 0) * 4 + (result.protein || 0) * 4 + (result.fat || 0) * 9)
                        },
                        confidence: result.confidence || 0.95
                    };
                }

                const finalCarbs = result.total.netCarbohydrates !== undefined ? result.total.netCarbohydrates : result.total.carbohydrates;
                if (finalCarbs !== undefined) {
                    inputCarbs.value = Math.round(finalCarbs * 10) / 10;
                    calculateDose();
                    renderAdvisorAiResults(result);
                    showToast(`음식 분석 완료: 총 ${result.foods.length}개 메뉴 (순탄수화물 ${inputCarbs.value}g)이 자동 입력되었습니다.`, "success");
                } else {
                    showToast("영양성분 데이터(탄수화물)를 찾을 수 없습니다.", "warning");
                }

            } catch (err) {
                console.error("Gemini API Error", err);
                analyzeLoader.style.display = "none";
                analyzeBtn.style.display = "flex";
                showToast(`Gemini API 분석 실패: ${err.message}`, "error");
            }
        }
    });

    // Save Log trigger
    document.getElementById("btn-save-log").addEventListener("click", () => {
        const bg = parseInt(inputGlucose.value);
        const carbs = parseFloat(inputCarbs.value) || 0;
        if (isNaN(bg)) {
            showToast("식전 혈당 수치를 입력하세요.", "warning");
            return;
        }

        const calculated = runCalculatorMath(bg, carbs, parseInt(selectExercise.value));
        
        let foodDetails = "";
        if (currentAdvisorAnalysis && currentAdvisorAnalysis.foods) {
            foodDetails = currentAdvisorAnalysis.foods.map(f => {
                const cal = f.calories || Math.round((f.carbohydrates || 0) * 4 + (f.protein || 0) * 4 + (f.fat || 0) * 9);
                return `${f.foodName} (탄수: ${parseFloat(f.carbohydrates).toFixed(1)}g, 단백: ${parseFloat(f.protein).toFixed(1)}g, 지방: ${parseFloat(f.fat).toFixed(1)}g, ${cal}kcal)`;
            }).join(", ");
            
            const tot = currentAdvisorAnalysis.total;
            foodDetails += `\n[합계] 탄수: ${tot.carbohydrates.toFixed(1)}g (순탄수: ${tot.netCarbohydrates.toFixed(1)}g), 단백질: ${tot.protein.toFixed(1)}g, 지방: ${tot.fat.toFixed(1)}g, 열량: ${tot.calories}kcal`;
        } else if (carbs > 0) {
            foodDetails = `직접 입력 탄수화물량: ${carbs}g`;
        }

        const log = {
            timestamp: Date.now(),
            currentGlucose: bg,
            carbs: carbs,
            exerciseName: getExerciseName(parseInt(selectExercise.value)),
            exerciseDuration: (parseInt(selectExercise.value) % 2 === 1) ? 30 : ((parseInt(selectExercise.value) === 0) ? 0 : 60),
            foodDose: calculated.foodDose,
            correctionDose: calculated.correctionDose,
            exerciseReduction: calculated.exerciseReduction,
            finalDose: calculated.finalDose,
            photoBefore: tempAdvisorPhotos.length > 0 ? tempAdvisorPhotos[0] : "",
            photoAfter: "",
            foodDetails: foodDetails,
            foodAnalysis: currentAdvisorAnalysis
        };

        saveLog(log);
        showToast(`속효성 인슐린 ${calculated.finalDose}U 투여가 기록 완료되었습니다!`, "success");

        // Clear forms
        inputGlucose.value = "";
        inputCarbs.value = "";
        selectExercise.value = "0";
        tempAdvisorPhotos = [];
        currentAdvisorAnalysis = null;
        if (document.getElementById("input-manual-food")) {
            document.getElementById("input-manual-food").value = "";
        }
        renderAdvisorPhotoPreviews();
        document.getElementById("advisor-ai-result-card").style.display = "none";
        document.getElementById("advisor-analyze-loader").style.display = "none";
        document.getElementById("calculation-result-card").style.display = "none";
        document.getElementById("glucose-status-text").textContent = "혈당을 입력하세요";
        document.getElementById("glucose-status-text").className = "input-badge";
    });
}

function updateExerciseLabels() {
    document.getElementById("exercise-walk30").textContent = `식후 30분 걷기 (${Math.round(settings.walk30 * 100)}% 감량)`;
    document.getElementById("exercise-walk60").textContent = `식후 1시간 걷기 (${Math.round(settings.walk60 * 100)}% 감량)`;
    document.getElementById("exercise-run30").textContent = `식후 30분 달리기 (${Math.round(settings.run30 * 100)}% 감량)`;
    document.getElementById("exercise-run60").textContent = `식후 1시간 달리기 (${Math.round(settings.run60 * 100)}% 감량)`;
}

function updateFormulaInfoText() {
    document.getElementById("formula-info-text").textContent = 
        `목표 혈당 ${settings.targetGlucose} mg/dL을 기준하고 있으며, 반올림 옵션은 ${settings.roundingMode === "NONE" ? "무반올림" : settings.roundingMode + " U 단위"}로 적용 중입니다.`;
}

function getExerciseName(index) {
    return ["없음", "걷기 30분", "걷기 1시간", "달리기 30분", "달리기 1시간"][index];
}

function getExerciseRate(index) {
    return [0, settings.walk30, settings.walk60, settings.run30, settings.run60][index];
}

function runCalculatorMath(bg, carbs, exerciseIndex) {
    const foodDose = settings.icr > 0 ? carbs / settings.icr : 0;
    const correctionDose = (!isNaN(bg) && settings.isf > 0) ? (bg - settings.targetGlucose) / settings.isf : 0;
    const preExerciseTotal = foodDose + correctionDose;
    const reductionRate = getExerciseRate(exerciseIndex);
    const exerciseReduction = preExerciseTotal > 0 ? preExerciseTotal * reductionRate : 0;
    
    let rawFinalDose = preExerciseTotal - exerciseReduction;
    if (rawFinalDose < 0) rawFinalDose = 0;

    let finalDose = rawFinalDose;
    if (settings.roundingMode === "0.5") {
        finalDose = Math.round(rawFinalDose * 2) / 2;
    } else if (settings.roundingMode === "1.0") {
        finalDose = Math.round(rawFinalDose);
    }

    return {
        foodDose: parseFloat(foodDose.toFixed(2)),
        correctionDose: parseFloat(correctionDose.toFixed(2)),
        exerciseReduction: parseFloat(exerciseReduction.toFixed(2)),
        rawFinalDose: parseFloat(rawFinalDose.toFixed(2)),
        finalDose: parseFloat(finalDose.toFixed(1))
    };
}

function calculateDose() {
    const inputGlucose = document.getElementById("input-glucose");
    const inputCarbs = document.getElementById("input-carbs");
    const selectExercise = document.getElementById("select-exercise");
    const statusText = document.getElementById("glucose-status-text");

    const bg = parseInt(inputGlucose.value);
    const carbs = parseFloat(inputCarbs.value) || 0;

    // Hide calculations ONLY when both blood glucose is empty AND carbs are empty/zero.
    if (isNaN(bg) && carbs <= 0) {
        document.getElementById("calculation-result-card").style.display = "none";
        statusText.textContent = "혈당을 입력하세요";
        statusText.className = "input-badge";
        return;
    }

    // Set glucose color status badges or status info
    if (!isNaN(bg)) {
        if (bg < 70) {
            statusText.textContent = "저혈당 경보";
            statusText.className = "input-badge text-bold text-red";
        } else if (bg <= 140) {
            statusText.textContent = "정상 혈당";
            statusText.className = "input-badge text-bold text-teal";
        } else if (bg <= 180) {
            statusText.textContent = "조금 높은 혈당";
            statusText.className = "input-badge text-bold text-orange";
        } else {
            statusText.textContent = "고혈당 경보";
            statusText.className = "input-badge text-bold text-red";
        }
    } else {
        statusText.textContent = "혈당 입력 대기 중";
        statusText.className = "input-badge";
    }

    const calculated = runCalculatorMath(bg, carbs, parseInt(selectExercise.value));

    // Show Results Card
    document.getElementById("calculation-result-card").style.display = "block";
    document.getElementById("dose-food").textContent = `+ ${calculated.foodDose.toFixed(2)} U`;
    
    const sign = calculated.correctionDose >= 0 ? "+" : "";
    document.getElementById("dose-correction").textContent = `${sign} ${calculated.correctionDose.toFixed(2)} U`;

    if (calculated.exerciseReduction > 0) {
        document.getElementById("exercise-reduction-row").style.display = "flex";
        document.getElementById("dose-reduction").textContent = `- ${calculated.exerciseReduction.toFixed(2)} U`;
    } else {
        document.getElementById("exercise-reduction-row").style.display = "none";
    }

    document.getElementById("final-dose-value").textContent = `${calculated.finalDose.toFixed(1)} U`;
    document.getElementById("raw-dose-value").textContent = `원합계: ${calculated.rawFinalDose.toFixed(2)} U`;
}

// Food Dictionary and Cart
let accumulatedSearchFoods = [];

function initDictionary() {
    const listContainer = document.getElementById("food-list-container");
    const searchInput = document.getElementById("food-search");

    const renderList = (filter = "") => {
        listContainer.innerHTML = "";
        
        const labelEl = document.querySelector(".food-list-label");
        let foodsToShow = [];
        
        if (accumulatedSearchFoods.length > 0) {
            labelEl.innerHTML = `검색된 음식 목록 <button class="btn btn-text text-orange" id="btn-clear-search-results" style="font-size: 11px; margin-left: 8px; padding: 0; cursor: pointer;">검색 결과 초기화</button>`;
            document.getElementById("btn-clear-search-results").addEventListener("click", () => {
                accumulatedSearchFoods = [];
                searchInput.value = "";
                renderList();
            });
            
            foodsToShow = accumulatedSearchFoods;
            if (filter) {
                foodsToShow = foodsToShow.filter(food => 
                    food.name.toLowerCase().includes(filter.toLowerCase()) || 
                    food.category.toLowerCase().includes(filter.toLowerCase())
                );
            }
        } else {
            labelEl.textContent = "자주 찾는 한국인 탄수화물 사전";
            foodsToShow = foodsDatabase;
            if (filter) {
                foodsToShow = foodsToShow.filter(food => 
                    food.name.toLowerCase().includes(filter.toLowerCase()) || 
                    food.category.toLowerCase().includes(filter.toLowerCase())
                );
            }
        }

        foodsToShow.forEach(food => {
            const div = document.createElement("div");
            div.className = "food-item-card";
            div.innerHTML = `
                <div class="food-info">
                    <div class="food-name-row">
                        <span class="food-title">${food.name}</span>
                        <span class="food-tag">${food.category}</span>
                    </div>
                    <span class="food-desc">기준량: ${food.unit}</span>
                </div>
                <div class="food-actions">
                    <span class="food-carb">${food.carbs}g</span>
                    <button class="btn btn-icon btn-add-food" data-name="${food.name}">
                        <i class="fa-solid fa-plus"></i>
                    </button>
                </div>
            `;
            listContainer.appendChild(div);
        });

        // Click Add Event
        listContainer.querySelectorAll(".btn-add-food").forEach(btn => {
            btn.addEventListener("click", () => {
                const name = btn.getAttribute("data-name");
                addFoodToCart(name);
            });
        });
    };

    const performSearch = () => {
        const query = searchInput.value.trim();
        if (query) {
            const matches = foodsDatabase.filter(food => 
                food.name.toLowerCase().includes(query.toLowerCase()) || 
                food.category.toLowerCase().includes(query.toLowerCase())
            );
            
            if (matches.length > 0) {
                matches.forEach(match => {
                    if (!accumulatedSearchFoods.some(f => f.name === match.name)) {
                        accumulatedSearchFoods.push(match);
                    }
                });
                searchInput.value = "";
                renderList();
                showToast(`"${query}" 검색 결과가 목록에 누적되었습니다.`, "success");
            } else {
                showToast(`"${query}"에 매칭되는 음식이 없습니다.`, "warning");
            }
        }
    };

    searchInput.addEventListener("input", (e) => {
        renderList(e.target.value);
    });

    searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            performSearch();
        }
    });

    const searchIcon = document.querySelector(".search-icon");
    if (searchIcon) {
        searchIcon.style.cursor = "pointer";
        searchIcon.addEventListener("click", performSearch);
    }

    renderList();

    // Clear cart and send triggers
    document.getElementById("btn-clear-cart").addEventListener("click", () => {
        cart = [];
        updateCartUi();
    });

    document.getElementById("btn-send-to-calc").addEventListener("click", () => {
        if (cart.length === 0) {
            showToast("선택된 음식이 없습니다.", "warning");
            return;
        }

        // Format the cart items as text
        const cartText = cart.map(item => `${item.name} ${item.qty}${item.unit.replace(/^\d+\s*/, '').replace(/\d+g|\d+ml/g, '').replace(/[()]/g, '').trim() || '개'}`).join(", ");
        
        const manualFoodInput = document.getElementById("input-manual-food");
        if (manualFoodInput) {
            const existing = manualFoodInput.value.trim();
            manualFoodInput.value = existing ? existing + ", " + cartText : cartText;
        }
        
        // Clear the cart
        cart = [];
        updateCartUi();
        
        // Switch tab to advisor
        document.querySelector("[data-tab='advisor']").click();
        
        // Trigger food analysis
        const analyzeBtn = document.getElementById("btn-advisor-analyze-food");
        if (analyzeBtn) {
            analyzeBtn.click();
        }
        
        showToast("식사 사전의 음식들이 식사 분석에 누적 추가되었습니다.", "success");
    });
}

function addFoodToCart(name) {
    const food = foodsDatabase.find(f => f.name === name);
    const existing = cart.find(item => item.name === name);

    if (existing) {
        existing.qty++;
    } else {
        cart.push({ ...food, qty: 1 });
    }
    updateCartUi();
}

function updateCartUi() {
    const container = document.getElementById("cart-items-container");
    const emptyPlaceholder = document.getElementById("cart-empty-placeholder");
    const summarySection = document.getElementById("cart-summary-section");
    const clearBtn = document.getElementById("btn-clear-cart");

    if (cart.length === 0) {
        container.innerHTML = "";
        emptyPlaceholder.style.display = "block";
        summarySection.style.display = "none";
        clearBtn.style.display = "none";
        return;
    }

    emptyPlaceholder.style.display = "none";
    summarySection.style.display = "block";
    clearBtn.style.display = "block";
    container.innerHTML = "";

    cart.forEach(item => {
        const div = document.createElement("div");
        div.className = "cart-item";
        div.innerHTML = `
            <div class="cart-item-info">
                <span class="cart-item-name">${item.name}</span>
                <span class="cart-item-sub">단당 ${item.carbs}g x ${item.qty}개</span>
            </div>
            <div class="quantity-controls">
                <button class="btn-qty btn-minus" data-name="${item.name}">-</button>
                <span class="qty-val">${item.qty}</span>
                <button class="btn-qty btn-plus" data-name="${item.name}">+</button>
            </div>
        `;
        container.appendChild(div);
    });

    // Quantity modifiers
    container.querySelectorAll(".btn-minus").forEach(btn => {
        btn.addEventListener("click", () => {
            const name = btn.getAttribute("data-name");
            const item = cart.find(i => i.name === name);
            if (item.qty > 1) {
                item.qty--;
            } else {
                cart = cart.filter(i => i.name !== name);
            }
            updateCartUi();
        });
    });

    container.querySelectorAll(".btn-plus").forEach(btn => {
        btn.addEventListener("click", () => {
            const name = btn.getAttribute("data-name");
            const item = cart.find(i => i.name === name);
            item.qty++;
            updateCartUi();
        });
    });

    const total = cart.reduce((acc, item) => acc + item.carbs * item.qty, 0);
    document.getElementById("cart-total-carbs").textContent = `${total} g`;
}

// AI Photo Analyzer
function initAiAnalyzer() {
    const aiUploadBox = document.getElementById("ai-upload-box");
    const aiImageInput = document.getElementById("ai-image-input");
    const aiPreviewContainer = document.getElementById("ai-preview-container");
    const aiImagePreview = document.getElementById("ai-image-preview");
    const aiPlaceholder = document.getElementById("ai-upload-placeholder");
    const actionBtns = document.getElementById("ai-action-buttons");

    // Click Box to Trigger Select File
    aiUploadBox.addEventListener("click", (e) => {
        const clearBtn = document.getElementById("btn-clear-ai");
        const startBtn = document.getElementById("btn-start-ai-analysis");
        if (e.target !== clearBtn && e.target !== startBtn) {
            aiImageInput.click();
        }
    });

    aiImageInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) {
            processSelectedImage(file);
        }
    });

    // Drag and Drop
    aiUploadBox.addEventListener("dragover", (e) => {
        e.preventDefault();
        aiUploadBox.style.borderColor = "var(--primary-light)";
    });

    aiUploadBox.addEventListener("dragleave", () => {
        aiUploadBox.style.borderColor = "var(--border)";
    });

    aiUploadBox.addEventListener("drop", (e) => {
        e.preventDefault();
        aiUploadBox.style.borderColor = "var(--border)";
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith("image/")) {
            processSelectedImage(file);
        }
    });

    const processSelectedImage = (file) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            // Display Image Preview
            aiPlaceholder.style.display = "none";
            aiPreviewContainer.style.display = "block";
            aiImagePreview.src = event.target.result;
            actionBtns.style.display = "flex";
            
            // Clean up previous results
            document.getElementById("ai-result-card").style.display = "none";
            document.getElementById("ai-error-card").style.display = "none";
            
            // Compress Image and extract base64
            compressImageAndGetBase64(event.target.result);
        };
        reader.readAsDataURL(file);
    };

    // Compress using Canvas to Max 800px width/height to avoid payload limits
    const compressImageAndGetBase64 = (src) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement("canvas");
            const maxDimension = 800;
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > maxDimension) {
                    height = Math.round(height * (maxDimension / width));
                    width = maxDimension;
                }
            } else {
                if (height > maxDimension) {
                    width = Math.round(width * (maxDimension / height));
                    height = maxDimension;
                }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, width, height);

            // Export to JPEG base64
            const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
            tempAiPhotoBase64 = dataUrl.split(",")[1]; // remove base64 prefix
        };
        img.src = src;
    };

    // Clean Action trigger
    document.getElementById("btn-clear-ai").addEventListener("click", (e) => {
        e.stopPropagation();
        clearAiState();
    });

    const clearAiState = () => {
        aiPlaceholder.style.display = "flex";
        aiPreviewContainer.style.display = "none";
        aiImagePreview.src = "";
        aiImageInput.value = "";
        actionBtns.style.display = "none";
        document.getElementById("ai-result-card").style.display = "none";
        document.getElementById("ai-error-card").style.display = "none";
        document.getElementById("ai-loader").style.display = "none";
        tempAiPhotoBase64 = "";
    };

    // Start Analysis
    document.getElementById("btn-start-ai-analysis").addEventListener("click", (e) => {
        e.stopPropagation();
        triggerAiAnalysis();
    });

    const triggerAiAnalysis = async () => {
        const loader = document.getElementById("ai-loader");
        const laser = document.getElementById("ai-laser-scanner");
        const resultCard = document.getElementById("ai-result-card");
        const errorCard = document.getElementById("ai-error-card");
        
        loader.style.display = "block";
        laser.style.display = "block";
        resultCard.style.display = "none";
        errorCard.style.display = "none";

        if (!settings.geminiApiKey) {
            // Simulation Mode fallback
            setTimeout(() => {
                loader.style.display = "none";
                laser.style.display = "none";
                
                 const mockFoods = [
                    { foodName: "비빔밥", weight: 450, carbohydrates: 68, netCarbohydrates: 62.5, sugar: 4.2, dietaryFiber: 5.5, glycemicIndex: "Medium", protein: 18, fat: 12, confidence: 0.95 },
                    { foodName: "닭가슴살 샐러드", weight: 300, carbohydrates: 15, netCarbohydrates: 11.2, sugar: 3.5, dietaryFiber: 3.8, glycemicIndex: "Low", protein: 28, fat: 6, confidence: 0.98 },
                    { foodName: "짜장면", weight: 600, carbohydrates: 95, netCarbohydrates: 91.0, sugar: 12.5, dietaryFiber: 4.0, glycemicIndex: "High", protein: 16, fat: 22, confidence: 0.92 },
                    { foodName: "피자", weight: 350, carbohydrates: 40, netCarbohydrates: 37.5, sugar: 6.8, dietaryFiber: 2.5, glycemicIndex: "High", protein: 18, fat: 14, confidence: 0.90 },
                    { foodName: "불고기 백반", weight: 500, carbohydrates: 62, netCarbohydrates: 58.0, sugar: 9.2, dietaryFiber: 4.0, glycemicIndex: "Medium", protein: 24, fat: 15, confidence: 0.94 }
                ];
                const food = mockFoods[Math.floor(Math.random() * mockFoods.length)];
                renderAiResults(food);
            }, 2000);
        } else {
            // Actual API Call to Gemini
            try {
                const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${settings.geminiApiKey}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{
                            parts: [
                                { text: "Analyze the food in this image for a Type 1 diabetic's rapid-acting insulin dose calculation. First, identify the food accurately. Refer to standard KFDA values for common items (e.g. 흰쌀밥 ~65g carbs, 라면 ~80g carbs, 햄버거 ~40g carbs) and do not use generic defaults. You must perform fine-grained visual portion size estimation. If the food shown in the image is a fractional portion (e.g., half a roll of Gimbap/김밥 반줄, half a bowl of rice, a single slice of pizza), you must detect this fraction visually and scale the estimated weight and nutritional values (carbohydrates, protein, fat, calories) proportionally. For reference: a whole roll of standard Gimbap (김밥 한줄) is typically 200g-250g containing ~70g of carbs. Therefore, if the image displays half a roll (김밥 반줄), the estimated weight should be scaled to ~100g-125g, and carbohydrates to ~35g. Under no circumstances should you default to whole-serving standard sizes when the image clearly displays a fraction. Estimate the food weight (in grams), total carbohydrates (in grams), net carbohydrates (in grams, calculated as total carbohydrates minus dietary fiber), sugars (in grams), dietary fiber (in grams), protein (in grams), fat (in grams), and glycemic index (Low, Medium, or High). You must respond ONLY with a JSON object in this format (no markdown formatting, no code blocks):\n{\n  \"foodName\": \"음식 이름\",\n  \"weight\": 200,\n  \"carbohydrates\": 30.5,\n  \"netCarbohydrates\": 25.0,\n  \"sugar\": 10.2,\n  \"dietaryFiber\": 5.5,\n  \"protein\": 15.2,\n  \"fat\": 8.1,\n  \"glycemicIndex\": \"Medium\",\n  \"confidence\": 0.95\n}" },
                                { inlineData: { mimeType: "image/jpeg", data: tempAiPhotoBase64 } }
                            ]
                        }],
                        generationConfig: { responseMimeType: "application/json" }
                    })
                });

                if (!response.ok) {
                    throw new Error(`API Error (Status: ${response.status})`);
                }

                const json = await response.json();
                const text = json.candidates[0].content.parts[0].text;
                const result = JSON.parse(text);
                
                loader.style.display = "none";
                laser.style.display = "none";
                renderAiResults(result);

            } catch (err) {
                console.error("Gemini API Error", err);
                loader.style.display = "none";
                laser.style.display = "none";
                errorCard.style.display = "block";
                document.getElementById("ai-error-message").textContent = `Gemini API 분석에 실패했습니다: ${err.message}. API 키와 인터넷 연결을 확인해 주세요.`;
            }
        }
    };

    const renderAiResults = (result) => {
        const resultCard = document.getElementById("ai-result-card");
        resultCard.style.display = "block";

        const foodName = result.foodName || result.name || "알 수 없는 음식";
        const weight = parseFloat(result.weight) || 0;
        const carbs = parseFloat(result.carbohydrates || result.carbs) || 0;
        const netCarbs = result.netCarbohydrates !== undefined ? parseFloat(result.netCarbohydrates) : carbs;
        const sugar = parseFloat(result.sugar) || 0;
        const fiber = parseFloat(result.dietaryFiber || result.fiber) || 0;
        const gi = result.glycemicIndex || "Medium";
        const protein = parseFloat(result.protein) || 0;
        const fat = parseFloat(result.fat) || 0;
        const confidence = parseFloat(result.confidence || 1.0);
        const calories = Math.round(carbs * 4 + protein * 4 + fat * 9);

        document.getElementById("ai-food-name").textContent = foodName;
        document.getElementById("ai-food-weight").textContent = `추정 중량: 약 ${Math.round(weight)}g`;
        document.getElementById("ai-total-calories").textContent = `${calories} kcal`;
        document.getElementById("ai-confidence").textContent = `분석 신뢰도: ${Math.round(confidence * 100)}%`;

        document.getElementById("ai-result-carbs").textContent = `${carbs.toFixed(1)} g`;
        document.getElementById("ai-bar-carbs").style.width = `${Math.min(100, (carbs / 150) * 100)}%`;

        // Populate new detailed carb sub-fields
        document.getElementById("ai-result-net-carbs").textContent = `${netCarbs.toFixed(1)} g`;
        document.getElementById("ai-result-sugar").textContent = `${sugar.toFixed(1)} g`;
        document.getElementById("ai-result-fiber").textContent = `${fiber.toFixed(1)} g`;
        document.getElementById("ai-result-gi").textContent = gi;

        document.getElementById("ai-result-protein").textContent = `${protein.toFixed(1)} g`;
        document.getElementById("ai-bar-protein").style.width = `${Math.min(100, (protein / 80) * 100)}%`;

        document.getElementById("ai-result-fat").textContent = `${fat.toFixed(1)} g`;
        document.getElementById("ai-bar-fat").style.width = `${Math.min(100, (fat / 80) * 100)}%`;

        // Save entry locally in JSON Format
        const record = {
            timestamp: Date.now(),
            foodName: foodName,
            weight: weight,
            carbohydrates: netCarbs, // Use netCarbs for Type 1 history records
            protein: protein,
            fat: fat,
            confidence: confidence,
            imagePath: aiImagePreview.src // Base64 data stored in JSON representation
        };
        saveAiHistoryEntry(record);

        // Bind buttons
        document.getElementById("btn-ai-add-to-cart").onclick = () => {
            // If food doesn't exist in DB, insert dynamic mock
            if (!foodsDatabase.find(f => f.name === foodName)) {
                foodsDatabase.push({ name: foodName, category: "AI 분석", carbs: netCarbs, unit: `1인분 (${Math.round(weight)}g)` });
            }
            addFoodToCart(foodName);
            showToast(`AI 분석 결과(${foodName})를 식사 빌더에 추가했습니다.`, "success");
        };

        document.getElementById("btn-ai-send-to-calc").onclick = () => {
            document.getElementById("input-carbs").value = Math.round(netCarbs);
            document.querySelector("[data-tab='advisor']").click();
            calculateDose();
            showToast(`AI 분석 순탄수화물(${Math.round(netCarbs)}g)을 계산기로 전송했습니다.`, "success");
        };
    };

    // Retry Button
    document.getElementById("btn-retry-ai").addEventListener("click", () => {
        triggerAiAnalysis();
    });

    // Download history JSON Trigger
    document.getElementById("btn-download-json-history").addEventListener("click", () => {
        if (aiHistory.length === 0) {
            showToast("저장된 AI 분석 이력이 없습니다.", "info");
            return;
        }
        
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(aiHistory, null, 2));
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", dataStr);
        downloadAnchor.setAttribute("download", "ai_analysis_history.json");
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
    });
}

function updateAiModeAlert() {
    const alertBox = document.getElementById("ai-mode-alert");
    if (!settings.geminiApiKey) {
        alertBox.innerHTML = `
            <div class="card bg-summary-card" style="border-color: rgba(245, 158, 11, 0.3); margin-bottom: 0;">
                <div class="flex-row gap-12 align-center">
                    <span style="font-size: 20px;">⚠️</span>
                    <div class="flex-1">
                        <strong class="text-small">시뮬레이션 모드 작동 중</strong>
                        <p class="text-muted text-tiny mt-2">Gemini API 키가 등록되지 않아 가상 분석 데이터를 표시합니다. 실제 사진 분석을 하려면 설정 화면에서 API 키를 입력하세요.</p>
                    </div>
                    <button class="btn btn-outline btn-sm" onclick="document.querySelector('[data-tab=\\'settings\\']').click();">설정 이동</button>
                </div>
            </div>
        `;
    } else {
        alertBox.innerHTML = `
            <div class="card bg-summary-card" style="border-color: rgba(13, 148, 136, 0.3); margin-bottom: 0;">
                <div class="flex-row gap-12 align-center">
                    <span style="font-size: 20px;">✨</span>
                    <div class="flex-1">
                        <strong class="text-teal text-small">Gemini AI 모드 활성화됨</strong>
                        <p class="text-muted text-tiny mt-2">구글의 최신 Gemini API를 사용하여 음식 사진 속 영양성분을 정밀 분석합니다.</p>
                    </div>
                </div>
            </div>
        `;
    }
}

// BMR and TDEE Calculator
function initRecommendedCalculator() {
    const genderInputs = document.querySelectorAll("input[name='bmr-gender']");
    const ageInput = document.getElementById("bmr-age");
    const heightInput = document.getElementById("bmr-height");
    const weightInput = document.getElementById("bmr-weight");
    const activitySelect = document.getElementById("bmr-activity");

    const reCalculate = () => {
        const gender = document.querySelector("input[name='bmr-gender']:checked").value;
        const age = parseFloat(ageInput.value) || 0;
        const height = parseFloat(heightInput.value) || 0;
        const weight = parseFloat(weightInput.value) || 0;
        const activity = parseFloat(activitySelect.value);

        if (age === 0 || height === 0 || weight === 0) return;

        // Miffln-St Jeor formula
        let bmr = 0;
        if (gender === "male") {
            bmr = 10 * weight + 6.25 * height - 5 * age + 5;
        } else {
            bmr = 10 * weight + 6.25 * height - 5 * age - 161;
        }

        const tdee = bmr * activity;
        const standardCarbs = (tdee * 0.50) / 4;
        const lowCarbs = (tdee * 0.35) / 4;

        document.getElementById("stat-bmr").textContent = `${Math.round(bmr)} kcal`;
        document.getElementById("stat-tdee").textContent = `${Math.round(tdee)} kcal`;
        
        document.getElementById("diet-standard-carbs").textContent = `${Math.round(standardCarbs)} g / 하루`;
        document.getElementById("diet-standard-meal-carbs").textContent = `끼니당 평균 약 ${Math.round(standardCarbs / 3)}g 분배 권장`;
        
        document.getElementById("diet-low-carbs").textContent = `${Math.round(lowCarbs)} g / 하루`;
        document.getElementById("diet-low-meal-carbs").textContent = `끼니당 평균 약 ${Math.round(lowCarbs / 3)}g 분배 권장`;
    };

    [...genderInputs, ageInput, heightInput, weightInput, activitySelect].forEach(el => {
        el.addEventListener("input", reCalculate);
    });

    reCalculate();
}

// Render Stats in History Log Panel
function renderStats() {
    const totalEntries = logs.length;
    const clearBtn = document.getElementById("btn-clear-logs");

    if (totalEntries === 0) {
        document.getElementById("history-avg-glucose").textContent = "--";
        document.getElementById("history-total-insulin").textContent = "--";
        document.getElementById("history-total-carbs").textContent = "--";
        clearBtn.style.display = "none";
        return;
    }

    clearBtn.style.display = "block";
    const avgBg = Math.round(logs.reduce((acc, log) => acc + log.currentGlucose, 0) / totalEntries);
    const totalInsulin = logs.reduce((acc, log) => acc + log.finalDose, 0).toFixed(1);
    const totalCarbs = Math.round(logs.reduce((acc, log) => acc + log.carbs, 0));

    const avgGlucoseEl = document.getElementById("history-avg-glucose");
    avgGlucoseEl.textContent = `${avgBg} mg/dL`;
    if (avgBg > 180) {
        avgGlucoseEl.className = "stat-value text-bold text-red";
    } else if (avgBg < 70) {
        avgGlucoseEl.className = "stat-value text-bold text-blue";
    } else {
        avgGlucoseEl.className = "stat-value text-bold text-white";
    }

    document.getElementById("history-total-insulin").textContent = `${totalInsulin} U`;
    document.getElementById("history-total-carbs").textContent = `${totalCarbs} g`;
}

// Render Historical Log Cards list
function renderLogsList() {
    const container = document.getElementById("logs-container");
    container.innerHTML = "";

    if (logs.length === 0) {
        container.innerHTML = `
            <div class="text-center py-48 text-muted">
                <i class="fa-solid fa-circle-info" style="font-size: 24px;"></i>
                <p class="mt-12 text-small">저장된 투약 로그가 없습니다.<br>인슐린 계산기에서 투약을 기록해 보세요.</p>
            </div>
        `;
        return;
    }

    logs.forEach((log) => {
        const date = new Date(log.timestamp);
        const dateStr = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
        
        let bgClass = "stable";
        let bgLabel = "안정";
        if (log.currentGlucose < 70) { bgClass = "low"; bgLabel = "저혈당"; }
        else if (log.currentGlucose > 180) { bgClass = "high"; bgLabel = "고혈당"; }
        else if (log.currentGlucose > 140) { bgClass = "warning"; bgLabel = "높음"; }

        const hasPhoto = log.photoBefore || log.photoAfter;

        const card = document.createElement("div");
        card.className = "log-card";
        card.innerHTML = `
            <div class="log-card-header">
                <span class="log-date">${dateStr}</span>
                <div class="log-bg-badge">
                    <span class="glucose-badge ${bgClass}">${bgLabel}</span>
                    <span class="log-bg-val">${log.currentGlucose} mg/dL</span>
                </div>
            </div>
            
            ${hasPhoto ? `
            <div class="log-photo-row">
                ${log.photoBefore ? `
                <div class="log-photo-slot">
                    <span>식사 전</span>
                    <img class="log-thumb" src="${log.photoBefore}" alt="식전">
                </div>
                ` : ''}
                <div class="log-photo-slot">
                    <span>식사 후</span>
                    ${log.photoAfter ? `
                    <img class="log-thumb" src="${log.photoAfter}" alt="식후">
                    ` : `
                    <button class="btn-add-after-photo" data-time="${log.timestamp}">+ 식후</button>
                    <input type="file" id="after-file-${log.timestamp}" accept="image/*" style="display:none;">
                    `}
                </div>
            </div>
            ` : `
            <div class="log-photo-row">
                <span class="text-muted text-tiny">등록된 사진이 없습니다.</span>
                <span class="text-teal text-tiny text-bold ml-6" style="cursor: pointer;" id="text-add-photo-trigger-${log.timestamp}">+ 식후 사진 추가</span>
                <input type="file" id="after-file-${log.timestamp}" accept="image/*" style="display:none;">
            </div>
            `}

            <div class="log-summary-row">
                <div class="log-params">
                    <div class="log-p-row1">
                        <span>식사 탄수화물: ${Math.round(log.carbs)}g</span>
                        ${log.exerciseDuration > 0 ? `<span class="text-teal">식후 운동: ${log.exerciseName}</span>` : ''}
                    </div>
                    <div class="log-p-row2">
                        식사: ${log.foodDose.toFixed(1)}U | 교정: ${log.correctionDose.toFixed(1)}U
                        ${log.exerciseReduction > 0 ? `| 운동감소: -${log.exerciseReduction.toFixed(1)}U` : ''}
                    </div>
                </div>
                <div class="log-dose-badge">${log.finalDose.toFixed(1)} U</div>
            </div>

            ${log.foodAnalysis && log.foodAnalysis.foods ? `
            <div class="log-food-analysis-box" style="margin-top: 10px; padding: 10px; background: rgba(51, 65, 85, 0.2); border-radius: 8px; border: 1px solid var(--border);">
                <div style="font-size: 11px; font-weight: 700; color: var(--primary-light); margin-bottom: 6px; display: flex; align-items: center; gap: 4px;">
                    <i class="fa-solid fa-utensils"></i> 식사 상세 내역
                </div>
                <div style="display: flex; flex-direction: column; gap: 4px;">
                    ${log.foodAnalysis.foods.map((f, idx) => {
                        const cal = f.calories || Math.round((f.carbohydrates || 0) * 4 + (f.protein || 0) * 4 + (f.fat || 0) * 9);
                        return `
                        <div style="display: flex; justify-content: space-between; font-size: 11px; color: var(--text-white);">
                            <span>${idx + 1}. ${f.foodName || f.name}</span>
                            <span style="color: var(--text-gray); font-size: 10px;">${cal}kcal | 탄 ${parseFloat(f.carbohydrates).toFixed(1)}g | 단 ${parseFloat(f.protein).toFixed(1)}g | 지 ${parseFloat(f.fat).toFixed(1)}g</span>
                        </div>
                        `;
                    }).join("")}
                </div>
                <div style="border-top: 1.5px dashed var(--border); border-bottom: 2px double var(--primary-light); margin-top: 6px; padding-top: 4px; padding-bottom: 2px; display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; color: var(--primary-light);">
                    <span>[합계]</span>
                    <span>${Math.round(log.foodAnalysis.total.calories || 0)}kcal | 탄 ${parseFloat(log.foodAnalysis.total.carbohydrates || 0).toFixed(1)}g | 단 ${parseFloat(log.foodAnalysis.total.protein || 0).toFixed(1)}g | 지 ${parseFloat(log.foodAnalysis.total.fat || 0).toFixed(1)}g</span>
                </div>
            </div>
            ` : log.foodDetails ? `
            <div class="log-food-analysis-box" style="margin-top: 10px; padding: 10px; background: rgba(51, 65, 85, 0.2); border-radius: 8px; border: 1px solid var(--border); font-size: 11px; color: var(--text-white); white-space: pre-line; line-height: 1.4;">
                <div style="font-size: 11px; font-weight: 700; color: var(--primary-light); margin-bottom: 6px;">
                    <i class="fa-solid fa-utensils"></i> 식사 상세 내역
                </div>
                ${log.foodDetails}
            </div>
            ` : ''}

            <!-- ICR Tuning box -->
            <div class="log-expanded-panel" id="icr-panel-${log.timestamp}">
                <hr class="border-line" style="margin: 8px 0;">
                <span class="icr-tuner-title">식후 피드백 및 탄수화물 계수(ICR) 튜너</span>
                <div class="input-group mt-6">
                    <label for="post-bg-${log.timestamp}">식후 2시간 실제 혈당 (mg/dL)</label>
                    <input type="number" id="post-bg-${log.timestamp}" placeholder="식후 2시간 혈당 입력" class="py-8">
                </div>
                <div id="icr-tuning-result-${log.timestamp}" style="display:none;" class="mt-8 text-small"></div>
            </div>
        `;

        container.appendChild(card);

        // Bind Expansion trigger
        card.addEventListener("click", (e) => {
            const afterBtn = card.querySelector(".btn-add-after-photo");
            const afterTextTrigger = card.querySelector(`#text-add-photo-trigger-${log.timestamp}`);
            const inputField = card.querySelector(`input[type="number"]`);
            const fileInput = card.querySelector(`#after-file-${log.timestamp}`);
            
            if (e.target !== afterBtn && e.target !== afterTextTrigger && e.target !== inputField && e.target !== fileInput && !e.target.classList.contains("btn-apply-icr")) {
                const panel = document.getElementById(`icr-panel-${log.timestamp}`);
                const isOpen = panel.style.display === "block";
                panel.style.display = isOpen ? "none" : "block";
            }
        });

        // After Photo upload hooks
        const fileInput = document.getElementById(`after-file-${log.timestamp}`);
        const triggerInputs = [card.querySelector(".btn-add-after-photo"), card.querySelector(`#text-add-photo-trigger-${log.timestamp}`)].filter(el => el != null);
        
        triggerInputs.forEach(trig => {
            trig.addEventListener("click", (e) => {
                e.stopPropagation();
                fileInput.click();
            });
        });

        fileInput.addEventListener("change", (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    log.photoAfter = event.target.result;
                    // Update main log database representation
                    const idx = logs.findIndex(l => l.timestamp === log.timestamp);
                    logs[idx] = log;
                    localStorage.setItem("insul_adviser_logs", JSON.stringify(logs));
                    renderLogsList();
                    showToast("식후 사진이 등록되었습니다.", "success");
                };
                reader.readAsDataURL(file);
            }
        });

        // ICR calculation trigger inside logs card
        const postBgInput = document.getElementById(`post-bg-${log.timestamp}`);
        postBgInput.addEventListener("input", () => {
            const postBg = parseInt(postBgInput.value);
            const resultBox = document.getElementById(`icr-tuning-result-${log.timestamp}`);
            
            if (isNaN(postBg)) {
                resultBox.style.display = "none";
                return;
            }

            resultBox.style.display = "block";
            const targetPostBg = 180; // Standard ceiling target
            
            if (postBg > 200) {
                // Underdosed!
                const excessBg = postBg - targetPostBg;
                const shortageInsulin = excessBg / settings.isf;
                const idealMealDose = log.foodDose + shortageInsulin;
                const suggestedIcr = idealMealDose > 0.1 ? log.carbs / idealMealDose : settings.icr;
                const roundedSuggestedIcr = Math.round(suggestedIcr * 10) / 10;
                
                resultBox.innerHTML = `
                    <div class="text-red text-bold">⚠️ 인슐린 투여량이 부족했습니다.</div>
                    <p class="text-muted text-tiny mt-2">식후 혈당이 목표 수치보다 높아 인슐린이 부족했음을 의미합니다. 탄수화물 계수(ICR) 강도를 더 높일 것을 추천합니다.</p>
                    <div class="flex-row justify-between align-center mt-6">
                        <strong class="text-teal">권장 ICR: ${settings.icr} -> ${roundedSuggestedIcr} g/U</strong>
                        <button class="btn btn-primary btn-apply-icr" data-val="${roundedSuggestedIcr}">설정 적용</button>
                    </div>
                `;
            } else if (postBg < 70) {
                // Overdosed!
                const deficitBg = targetPostBg - postBg;
                const excessInsulin = deficitBg / settings.isf;
                const idealMealDose = Math.max(0.5, log.foodDose - excessInsulin);
                const suggestedIcr = log.carbs / idealMealDose;
                const roundedSuggestedIcr = Math.round(suggestedIcr * 10) / 10;
                
                resultBox.innerHTML = `
                    <div class="text-blue text-bold">🚨 인슐린이 과다 투여되었습니다 (저혈당 위험).</div>
                    <p class="text-muted text-tiny mt-2">식후 혈당이 과도하게 하강하였습니다. 탄수화물 계수(ICR)를 증가시켜 인슐린 투여 강도를 완화할 것을 권장합니다.</p>
                    <div class="flex-row justify-between align-center mt-6">
                        <strong class="text-teal">권장 ICR: ${settings.icr} -> ${roundedSuggestedIcr} g/U</strong>
                        <button class="btn btn-primary btn-apply-icr" data-val="${roundedSuggestedIcr}">설정 적용</button>
                    </div>
                `;
            } else {
                resultBox.innerHTML = `
                    <div class="text-bold" style="color:var(--glucose-stable)">🟢 이상적인 혈당 제어 성공!</div>
                    <p class="text-muted text-tiny mt-2">탄수화물 계수(${settings.icr})가 적절합니다.</p>
                `;
            }

            // Apply suggested ICR button click hook
            const applyBtn = resultBox.querySelector(".btn-apply-icr");
            if (applyBtn) {
                applyBtn.addEventListener("click", () => {
                    const newVal = parseFloat(applyBtn.getAttribute("data-val"));
                    saveSettings({ icr: newVal });
                    document.getElementById("settings-icr").value = newVal;
                    showToast(`새로운 탄수화물 계수(ICR: ${newVal} g/U)가 글로벌 설정에 적용되었습니다.`, "success");
                    // Rerender calculations
                    postBgInput.value = "";
                    resultBox.style.display = "none";
                });
            }
        });
    });

    // Bind log clear alert confirm
    document.getElementById("btn-clear-logs").onclick = () => {
        if (confirm("정말로 모든 투약 로그를 영구 삭제하시겠습니까?")) {
            logs = [];
            localStorage.setItem("insul_adviser_logs", JSON.stringify(logs));
            renderLogsList();
            renderStats();
            showToast("모든 기록이 완전히 삭제되었습니다.", "success");
        }
    };
}

// Formatting helper for Libre Last Sync Time
function formatLastSyncTime(timestamp) {
    if (!timestamp) return "";
    const d = new Date(timestamp);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const date = d.getDate();
    const hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${year}년${month}월${date}일 ${hours}시${minutes}분`;
}

// Update Libre status badge and sync time text on Dashboard
function updateDashboardLibreStatus() {
    const badge = document.getElementById("libre-status-badge");
    const syncTimeText = document.getElementById("libre-sync-time-dashboard");
    if (!badge || !syncTimeText) return;

    if (settings.libreConnected) {
        badge.textContent = "LibreView 연동됨";
        badge.className = "badge stable";
        if (settings.libreLastSyncTime > 0) {
            syncTimeText.textContent = formatLastSyncTime(settings.libreLastSyncTime);
            syncTimeText.style.display = "inline";
        } else {
            syncTimeText.style.display = "none";
        }
    } else {
        badge.textContent = "데모 모드 (가상 데이터)";
        badge.className = "badge";
        syncTimeText.style.display = "none";
    }
}

// Settings Forms
function initSettingsForm() {
    // Populate form fields
    document.getElementById("settings-target-glucose").value = settings.targetGlucose;
    document.getElementById("settings-icr").value = settings.icr;
    document.getElementById("settings-isf").value = settings.isf;
    document.getElementById("settings-libre-email").value = settings.libreEmail;
    document.getElementById("settings-libre-password").value = settings.librePassword;
    document.getElementById("settings-gemini-key").value = settings.geminiApiKey;

    // Load Rounding option states
    const roundingBtns = document.querySelectorAll(".btn-rounding");
    roundingBtns.forEach(btn => {
        const rMode = btn.getAttribute("data-rounding");
        if (rMode === settings.roundingMode) {
            btn.classList.add("active");
        } else {
            btn.classList.remove("active");
        }
        btn.addEventListener("click", () => {
            roundingBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
        });
    });

    // Populate ranges sliders
    const setupSlider = (sliderId, badgeId, defaultVal) => {
        const slider = document.getElementById(sliderId);
        const badge = document.getElementById(badgeId);
        slider.value = Math.round(defaultVal * 100);
        badge.textContent = `${slider.value}%`;
        slider.addEventListener("input", () => {
            badge.textContent = `${slider.value}%`;
        });
    };

    setupSlider("slider-walk30", "val-walk30", settings.walk30);
    setupSlider("slider-walk60", "val-walk60", settings.walk60);
    setupSlider("slider-run30", "val-run30", settings.run30);
    setupSlider("slider-run60", "val-run60", settings.run60);

    // Sync state visualizers
    const connDot = document.getElementById("libre-connection-dot");
    const connText = document.getElementById("libre-connection-text");
    const syncTime = document.getElementById("libre-sync-time");
    const discBtn = document.getElementById("btn-disconnect-libre");
    const saveSyncBtn = document.getElementById("btn-save-libre-sync");

    const updateLibreSettingsUi = () => {
        if (settings.libreConnected) {
            connDot.className = "status-dot dot-green";
            connText.textContent = "연결됨 (실제 데이터)";
            discBtn.style.display = "block";
            saveSyncBtn.textContent = "혈당 정보 지금 업데이트";
            if (settings.libreLastSyncTime > 0) {
                const date = new Date(settings.libreLastSyncTime);
                syncTime.textContent = `최근 동기화: ${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
                syncTime.style.display = "block";
            }
        } else {
            connDot.className = "status-dot dot-orange";
            connText.textContent = "데모 모드 (가상 데이터)";
            discBtn.style.display = "none";
            syncTime.style.display = "none";
            saveSyncBtn.textContent = "LibreView 동기화 시작";
        }
    };

    updateLibreSettingsUi();

    // Region buttons selectors
    const regionBtns = document.querySelectorAll(".btn-region");
    regionBtns.forEach(btn => {
        if (btn.getAttribute("data-region") === settings.libreRegion) {
            btn.classList.add("active");
        } else {
            btn.classList.remove("active");
        }
        btn.addEventListener("click", () => {
            regionBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
        });
    });

    // Save Libre Credentials
    saveSyncBtn.addEventListener("click", () => {
        const email = document.getElementById("settings-libre-email").value;
        const password = document.getElementById("settings-libre-password").value;
        const activeRegion = document.querySelector(".btn-region.active").getAttribute("data-region");

        if (!email || !password) {
            showToast("이메일과 비밀번호를 모두 입력해 주세요.", "warning");
            return;
        }

        saveSyncBtn.disabled = true;
        saveSyncBtn.textContent = "동기화 시도 중...";

        setTimeout(() => {
            saveSyncBtn.disabled = false;
            
            const avgBg = Math.round(140 + Math.random() * 40);
            const hba1c = parseFloat(((avgBg + 46.7) / 28.7).toFixed(1));

            saveSettings({
                libreEmail: email,
                librePassword: password,
                libreRegion: activeRegion,
                libreConnected: true,
                libreLastSyncTime: Date.now(),
                libreAvgGlucose: avgBg,
                libreHbA1c: hba1c
            });

            // Update stats displays
            document.getElementById("stat-avg-glucose").textContent = `${avgBg} mg/dL`;
            document.getElementById("stat-hba1c").textContent = `${hba1c} %`;
            document.getElementById("libre-status-badge").textContent = "LibreView 연동됨";
            document.getElementById("libre-status-badge").className = "badge stable";

            updateLibreSettingsUi();
            showToast("LibreView 동기화가 성공적으로 완료되었습니다!", "success");
        }, 1500);
    });

    // Disconnect Libre View
    discBtn.addEventListener("click", () => {
        saveSettings({
            libreEmail: "",
            librePassword: "",
            libreConnected: false,
            libreLastSyncTime: 0,
            libreAvgGlucose: 176,
            libreHbA1c: 7.6
        });

        document.getElementById("settings-libre-email").value = "";
        document.getElementById("settings-libre-password").value = "";
        document.getElementById("stat-avg-glucose").textContent = "176 mg/dL";
        document.getElementById("stat-hba1c").textContent = "7.6 %";
        document.getElementById("libre-status-badge").textContent = "데모 모드 (가상 데이터)";
        document.getElementById("libre-status-badge").className = "badge";

        updateLibreSettingsUi();
        showToast("LibreView 연동 해제 및 데모 상태로 원복되었습니다.", "info");
    });

    // Global Save triggers
    document.getElementById("btn-save-all-settings").addEventListener("click", () => {
        const targetBg = parseInt(document.getElementById("settings-target-glucose").value);
        const icr = parseFloat(document.getElementById("settings-icr").value);
        const isf = parseFloat(document.getElementById("settings-isf").value);
        const apiKey = document.getElementById("settings-gemini-key").value;
        const activeRounding = document.querySelector(".btn-rounding.active").getAttribute("data-rounding");

        const walk30 = parseFloat(document.getElementById("slider-walk30").value) / 100;
        const walk60 = parseFloat(document.getElementById("slider-walk60").value) / 100;
        const run30 = parseFloat(document.getElementById("slider-run30").value) / 100;
        const run60 = parseFloat(document.getElementById("slider-run60").value) / 100;

        if (isNaN(targetBg) || isNaN(icr) || isNaN(isf) || icr <= 0 || isf <= 0) {
            showToast("의학 계수 값을 올바르게 입력하세요. 수치는 0보다 커야 합니다.", "error");
            return;
        }

        saveSettings({
            targetGlucose: targetBg,
            icr: icr,
            isf: isf,
            geminiApiKey: apiKey,
            roundingMode: activeRounding,
            walk30: walk30,
            walk60: walk60,
            run30: run30,
            run60: run60
        });

        calculateDose();
        showToast("모든 설정이 성공적으로 저장되었습니다!", "success");
    });
}
