document.addEventListener('DOMContentLoaded', () => {
    let state = {
        config: { act_type: 'D', city: '', object_name: '', contractor_rep: '', tech_super_rep: '', author_super_rep: '', other_reps: '', contractor_org: '', contractor_sign_name: '', tech_super_sign_name: '', author_super_sign_name: '', other_sign_name: '' },
        folders: [], acts: [], currentActId: null,
        ui: { sidebarOpen: true, formOpen: true, sidebarWidth: 288, formWidth: 400, pdfWidth: 500 }
    };

    const actsListEl = document.getElementById('acts-list');
    const form = document.getElementById('aosr-form');
    let draggedItem = null;

    const formatDate = (ds) => ds ? new Date(ds).toLocaleDateString('ru-RU') : '';

    const init = () => {
        const saved = localStorage.getItem('aosr_v16_final'); 
        if (saved) {
            state = JSON.parse(saved);
        } else {
            state.acts.push({ id: Date.now(), folderId: null, act_number: '1', custom_name: '', act_date: '', deviations: 'Отсутствуют', hidden_works: '', docs_lab: 'Отсутствует', docs_weld: 'отсутствуют', tests: 'Отсутствует' });
        }
        if (!state.currentActId && state.acts.length > 0) state.currentActId = state.acts[0].id;
        applyUIState(); initResizers(); renderActsList(); fillForm(); syncPreview();

        // Авто-показ инструкции только при САМОМ ПЕРВОМ входе
        const guideSeen = localStorage.getItem('aosr_guide_seen');
        if (!guideSeen) {
            localStorage.setItem('aosr_guide_seen', 'true');
            setTimeout(() => {
                window.showGuideModal();
            }, 400);
        }
    };

    const save = () => localStorage.setItem('aosr_v16_final', JSON.stringify(state));

    const applyUIState = () => {
        const s = document.getElementById('sidebar-panel'), f = document.getElementById('form-panel'), p = document.getElementById('pdf-section');
        if(s) { s.style.width = state.ui.sidebarWidth + 'px'; s.classList.toggle('panel-hidden', !state.ui.sidebarOpen); }
        const rs = document.getElementById('resizer-sidebar'); if(rs) rs.classList.toggle('panel-hidden', !state.ui.sidebarOpen);
        if(f) { f.style.width = state.ui.formWidth + 'px'; f.classList.toggle('panel-hidden', !state.ui.formOpen); }
        const rf = document.getElementById('resizer-form'); if(rf) rf.classList.toggle('panel-hidden', !state.ui.formOpen);
        if(p) p.style.width = state.ui.pdfWidth + 'px';
    };

    window.toggleSidebar = () => { state.ui.sidebarOpen = !state.ui.sidebarOpen; applyUIState(); save(); };
    window.toggleForm = () => { state.ui.formOpen = !state.ui.formOpen; applyUIState(); save(); };

    window.clearAllFields = () => {
        if (confirm('Очистить ВСЕ поля (настройки и данные текущего акта)?')) {
            state.config = { city: '', object_name: '', contractor_rep: '', tech_super_rep: '', author_super_rep: '', other_reps: '', contractor_org: '', contractor_sign_name: '', tech_super_sign_name: '', author_super_sign_name: '', other_sign_name: '' };
            const act = state.acts.find(a => a.id === state.currentActId);
            if (act) {
                act.act_number = ''; act.act_date = ''; act.work_name = ''; act.project_doc = '';
                act.materials = ''; act.additional_docs = ''; act.deviations = 'Отсутствуют';
                act.date_start = ''; act.date_end = ''; act.next_work = '';
                act.hidden_works = ''; act.docs_lab = 'Отсутствует'; act.docs_weld = 'отсутствуют'; act.tests = 'Отсутствует';
            }
            fillForm(); syncPreview(); save(); renderActsList();
        }
    };

    const initResizers = () => {
        const setup = (rId, pId, rev = false) => {
            const r = document.getElementById(rId), p = document.getElementById(pId);
            if (!r || !p) return;
            
            r.onmousedown = (e) => {
                e.preventDefault();
                let startX = e.clientX, startW = p.offsetWidth;
                
                document.body.style.userSelect = 'none';
                const pdfSection = document.getElementById('pdf-section');
                if (pdfSection) pdfSection.style.pointerEvents = 'none';

                document.onmousemove = (me) => {
                    let nw = rev ? startW - (me.clientX - startX) : startW + (me.clientX - startX);
                    if (nw > 150 && nw < 900) { 
                        p.style.width = nw + 'px'; 
                        if(pId==='sidebar-panel') state.ui.sidebarWidth=nw; 
                        if(pId==='form-panel') state.ui.formWidth=nw; 
                        if(pId==='pdf-section') state.ui.pdfWidth=nw; 
                    }
                };
                
                document.onmouseup = () => { 
                    document.onmousemove = null; 
                    document.onmouseup = null; 
                    
                    document.body.style.userSelect = '';
                    if (pdfSection) pdfSection.style.pointerEvents = '';
                    
                    save(); 
                };
            };
        };
        setup('resizer-sidebar', 'sidebar-panel'); setup('resizer-form', 'form-panel'); setup('resizer-pdf', 'pdf-section', true);
    };

    const renderActsList = () => {
        if(!actsListEl) return;
        actsListEl.innerHTML = '';
        const build = (pId, container, depth = 0) => {
            state.folders.filter(f => f.parentId === pId).forEach(folder => {
                const fWrap = document.createElement('div'); fWrap.className = 'mb-1';
                if(depth>0) fWrap.classList.add('ml-3','border-l','border-slate-600','pl-2');
                const h = document.createElement('div'); h.draggable = true; h.className = 'flex justify-between items-center p-2 bg-slate-700 rounded text-xs font-bold text-amber-400 cursor-pointer';
                h.innerHTML = `<div class="flex items-center gap-2 overflow-hidden pointer-events-none"><span>${folder.isOpen?'📂':'📁'}</span> <span class="truncate">${folder.name}</span></div><div class="flex gap-1"><button class="text-xs text-blue-400 px-1" onclick="event.stopPropagation(); window.renameFolder('${folder.id}')">ред.</button><button class="text-xs text-green-400 px-1" onclick="event.stopPropagation(); window.addSubFolder('${folder.id}')">✚</button><button class="text-xs text-red-400 px-1" onclick="event.stopPropagation(); window.deleteFolder('${folder.id}')">✕</button></div>`;
                h.onclick = () => { folder.isOpen = !folder.isOpen; save(); renderActsList(); };
                h.ondragstart = () => draggedItem = { id: folder.id, type: 'folder' };
                h.ondragover = (e) => e.preventDefault();
                h.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); if(draggedItem.type==='act') state.acts.find(a=>a.id===draggedItem.id).folderId=folder.id; else if(draggedItem.id!==folder.id) state.folders.find(f=>f.id===draggedItem.id).parentId=folder.id; save(); renderActsList(); };
                fWrap.appendChild(h);
                if(folder.isOpen) build(folder.id, fWrap, depth+1);
                container.appendChild(fWrap);
            });
            state.acts.filter(a => a.folderId === pId).forEach(act => {
                const aEl = document.createElement('div'); aEl.draggable = true;
                aEl.className = `flex justify-between items-center p-2 mt-1 rounded text-xs cursor-pointer ${state.currentActId === act.id ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`;
                if(depth>0) aEl.classList.add('ml-3');
                let actTitle = `Акт №${act.act_number || '?'}`; if (act.custom_name) actTitle += ` (${act.custom_name})`;
                aEl.innerHTML = `<div class="flex items-center gap-2 overflow-hidden pointer-events-none"><span class="truncate">${actTitle}</span></div><div class="flex gap-1"><button class="text-xs text-blue-400 px-1" onclick="event.stopPropagation(); window.renameAct(${act.id})">ред.</button><button class="text-xs text-red-400 px-1" onclick="event.stopPropagation(); window.deleteAct(${act.id})">✕</button></div>`;
                aEl.onclick = () => { state.currentActId = act.id; fillForm(); syncPreview(); renderActsList(); save(); };
                aEl.ondragstart = () => draggedItem = { id: act.id, type: 'act' };
                container.appendChild(aEl);
            });
        };
        build(null, actsListEl);
    };

    window.deleteFolder = (id) => {
        if(confirm('Удалить папку? Содержимое будет вынесено на уровень выше.')) {
            const folderToDelete = state.folders.find(f => f.id === id);
            state.acts.forEach(a => { if (a.folderId === id) a.folderId = folderToDelete.parentId; });
            state.folders.forEach(f => { if (f.parentId === id) f.parentId = folderToDelete.parentId; });
            state.folders = state.folders.filter(f => f.id !== id);
            save(); renderActsList();
        }
    };

    window.deleteAct = (id) => {
        if (state.acts.length === 1) return alert("Нельзя удалить последний акт");
        if(confirm('Вы уверены, что хотите удалить этот акт?')) {
            state.acts = state.acts.filter(a => a.id !== id);
            if (state.currentActId === id) state.currentActId = state.acts[0].id;
            save(); renderActsList(); fillForm(); syncPreview();
        }
    };

    // ==========================================
    // МАССОВОЕ УДАЛЕНИЕ АКТОВ
    // ==========================================

    window.updateDeleteCount = () => {
        const count = document.querySelectorAll('.act-delete-cb:checked').length;
        const countEl = document.getElementById('delete-count');
        const btnDelete = document.getElementById('btn-execute-delete');
        if(countEl) countEl.textContent = `Выбрано: ${count}`;
        if(btnDelete) {
            btnDelete.textContent = `Удалить (${count})`;
            btnDelete.disabled = (count === 0);
            if (count === 0) {
                btnDelete.classList.add('opacity-50', 'cursor-not-allowed');
            } else {
                btnDelete.classList.remove('opacity-50', 'cursor-not-allowed');
            }
        }
    };

    window.selectAllForDelete = (isChecked) => {
        document.querySelectorAll('.act-delete-cb').forEach(cb => cb.checked = isChecked);
        window.updateDeleteCount();
    };

    window.deleteActsBatchModal = () => {
        if (state.acts.length === 0) return alert('Список актов пуст');

        let existing = document.getElementById('delete-modal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'delete-modal';
        modal.className = 'fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[999999] no-print';
        
        let actsHtml = state.acts.map(a => {
            let title = `Акт №${a.act_number || '?'}`; 
            if (a.custom_name) title += ` (${a.custom_name})`;
            return `<label class="flex items-center gap-3 p-3 hover:bg-red-50 cursor-pointer border-b border-slate-100 last:border-b-0 transition">
                <input type="checkbox" value="${a.id}" class="act-delete-cb w-5 h-5 cursor-pointer text-red-600 rounded focus:ring-red-500" onchange="window.updateDeleteCount()">
                <span class="text-sm font-medium text-slate-700">${title}</span>
            </label>`;
        }).join('');

        modal.innerHTML = `
            <div class="bg-white rounded-xl shadow-2xl w-[450px] max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
                <div class="p-5 border-b bg-red-50 flex justify-between items-center border-red-100">
                    <h3 class="font-bold text-lg text-red-800 flex items-center gap-2">🗑️ Массовое удаление актов</h3>
                    <button onclick="document.getElementById('delete-modal').remove()" class="text-slate-400 hover:text-red-500 text-2xl font-bold leading-none transition">&times;</button>
                </div>
                <div class="p-5 flex-1 overflow-y-auto bg-slate-50/50">
                    <div class="mb-4 flex gap-2">
                        <button onclick="window.selectAllForDelete(true)" class="text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 px-3 py-2 rounded shadow-sm transition">Выбрать все</button>
                        <button onclick="window.selectAllForDelete(false)" class="text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 px-3 py-2 rounded shadow-sm transition">Снять все</button>
                    </div>
                    <div class="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm">
                        ${actsHtml}
                    </div>
                </div>
                <div class="p-5 border-t bg-white flex justify-between items-center">
                    <span class="text-sm font-bold text-red-600" id="delete-count">Выбрано: 0</span>
                    <div class="flex gap-2">
                        <button onclick="document.getElementById('delete-modal').remove()" class="px-5 py-2 bg-white border border-slate-300 hover:bg-slate-50 rounded text-sm font-medium transition text-slate-700">Отмена</button>
                        <button id="btn-execute-delete" onclick="window.executeDeleteSelected()" class="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded text-sm font-medium transition shadow opacity-50 cursor-not-allowed" disabled>Удалить (0)</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    };

    window.executeDeleteSelected = () => {
        const checkboxes = document.querySelectorAll('.act-delete-cb:checked');
        const selectedIds = Array.from(checkboxes).map(cb => parseInt(cb.value));
        
        if (selectedIds.length === 0) {
            alert('Пожалуйста, выберите хотя бы один акт для удаления!');
            return;
        }

        if (!confirm(`Вы действительно хотите удалить выбранные акты (${selectedIds.length} шт.)?`)) {
            return;
        }

        document.getElementById('delete-modal').remove();
        
        state.acts = state.acts.filter(a => !selectedIds.includes(a.id));
        
        if (state.acts.length === 0) {
            state.acts.push({
                id: Date.now(), 
                folderId: null, 
                act_number: '1', 
                custom_name: '', 
                act_date: '', 
                deviations: 'Отсутствуют', 
                hidden_works: '', 
                docs_lab: 'Отсутствует', 
                docs_weld: 'отсутствуют', 
                tests: 'Отсутствует'
            });
        }
        
        if (!state.acts.some(a => a.id === state.currentActId)) {
            state.currentActId = state.acts[0].id;
        }

        save(); 
        renderActsList(); 
        fillForm(); 
        syncPreview();
    };

    window.renameFolder = (id) => { const folder = state.folders.find(f => f.id === id); if (!folder) return; const newName = prompt('Новое имя:', folder.name); if (newName) { folder.name = newName.trim(); save(); renderActsList(); } };
    window.renameAct = (id) => { const act = state.acts.find(a => a.id === id); if (!act) return; const newName = prompt('Имя акта:', act.custom_name || ''); if (newName !== null) { act.custom_name = newName.trim(); save(); renderActsList(); } };
    window.addSubFolder = (pid) => { let n = prompt('Имя подпапки:'); if(n){ state.folders.push({id:'f'+Date.now(), name:n, parentId:pid, isOpen:true}); save(); renderActsList(); } };
    
    const btnAddFolder = document.getElementById('add-folder-btn'); 
    if(btnAddFolder) btnAddFolder.onclick = () => { let n = prompt('Имя папки:'); if(n){ state.folders.push({id:'f'+Date.now(), name:n, parentId:null, isOpen:true}); save(); renderActsList(); } };
    
    const btnAddAct = document.getElementById('add-act-btn'); 
    if(btnAddAct) btnAddAct.onclick = () => { 
        let cur = state.acts.find(a=>a.id===state.currentActId); 
        let initialWorkName = '';
        if (cur && cur.auto_transfer_next_work && cur.next_work) {
            initialWorkName = cur.next_work;
        }

        let newAct = {
            id: Date.now(), 
            folderId: cur ? cur.folderId : null, 
            custom_name: '', 
            act_number: (state.acts.length + 1).toString(), 
            act_date: '', 
            work_name: initialWorkName,
            project_doc: cur ? (cur.project_doc || '') : '',
            deviations: 'Отсутствуют', 
            hidden_works: '', 
            docs_lab: 'Отсутствует', 
            docs_weld: 'отсутствуют', 
            tests: 'Отсутствует',
            auto_transfer_next_work: false
        };

        state.acts.push(newAct); 
        state.currentActId = newAct.id;
        save(); renderActsList(); fillForm(); syncPreview();
    };

    const fillForm = () => { 
        let a = state.acts.find(x=>x.id===state.currentActId); 
        if(!a) return; 
        document.querySelectorAll('.config-field').forEach(i => {
            if (i.type === 'checkbox') i.checked = !!state.config[i.name];
            else i.value = state.config[i.name] || '';
        }); 
        document.querySelectorAll('.act-field').forEach(i => {
            if (i.type === 'checkbox') i.checked = !!a[i.name];
            else i.value = a[i.name] || '';
        }); 
    };
    
    const syncPreview = () => { 
        let a = state.acts.find(x=>x.id===state.currentActId); 
        if(!a) return;
        let comb = {...state.config, ...a}; 
        let actType = state.config.act_type || 'D';
        
        const tD = document.getElementById('template-D'); if(tD) tD.style.display = actType === 'D' ? 'block' : 'none';
        const tE = document.getElementById('template-E'); if(tE) tE.style.display = actType === 'E' ? 'block' : 'none';
        
        document.querySelectorAll('.app-e-only').forEach(el => {
            el.style.display = actType === 'E' ? 'block' : 'none';
        });
        
        document.querySelectorAll('.template-act, .aosr-page').forEach(template => {
            if (template.style.display !== 'none') {
                template.querySelectorAll('[data-output]').forEach(el => { 
                    let k = el.dataset.output; let v = comb[k]; 
                    if(['act_date','date_start','date_end'].includes(k)) v = formatDate(v); 
                    el.textContent = v||''; 
                });
            }
        });
    };

    if(form) {
        const handleFormInput = (e) => { 
            let {name, value, type, checked, className} = e.target; 
            let val = (type === 'checkbox') ? checked : value;
            if(className.includes('config')) state.config[name] = val; 
            else {
                let currentAct = state.acts.find(x=>x.id===state.currentActId);
                if(currentAct) currentAct[name] = val; 
            }
            syncPreview(); save(); 
            if(name==='act_number' || name==='custom_name') renderActsList(); 
        };
        form.oninput = handleFormInput;
        form.onchange = handleFormInput;
    }

    const up = document.getElementById('pdf-upload'), ps = document.getElementById('pdf-section'), pi = document.getElementById('pdf-iframe'), pf = document.getElementById('pdf-filename'), rp = document.getElementById('resizer-pdf');
    if(up) up.onchange = (e) => { let f = e.target.files[0]; if(f && f.type === 'application/pdf'){ if(pi) pi.src = URL.createObjectURL(f); if(pf) pf.innerText = f.name; if(ps){ ps.style.display='flex'; ps.classList.remove('panel-hidden'); } if(rp){ rp.style.display='block'; rp.classList.remove('panel-hidden'); } } };
    window.closePdf = () => { if(ps){ ps.style.display='none'; ps.classList.add('panel-hidden'); } if(rp){ rp.style.display='none'; rp.classList.add('panel-hidden'); } if(pi) pi.src=''; };

    window.printCurrentAct = () => { document.body.classList.remove('printing-all'); window.print(); };
    

    // ==========================================
    // НОВАЯ ЛОГИКА: ВЫБОР АКТОВ ДЛЯ ПЕЧАТИ
    // ==========================================

    window.updatePrintCount = () => {
        const count = document.querySelectorAll('.act-print-cb:checked').length;
        const countEl = document.getElementById('print-count');
        if(countEl) countEl.textContent = `Выбрано: ${count}`;
    };

    window.selectAllForPrint = (isChecked) => {
        document.querySelectorAll('.act-print-cb').forEach(cb => cb.checked = isChecked);
        window.updatePrintCount();
    };

    // Вызов модального окна выбора (заменяет старую кнопку "Печать всех")
    window.printAllActs = () => {
        let existing = document.getElementById('print-modal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'print-modal';
        modal.className = 'fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[999999] no-print';
        
        let actsHtml = state.acts.map(a => {
            let title = `Акт №${a.act_number || '?'}`; 
            if (a.custom_name) title += ` (${a.custom_name})`;
            return `<label class="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0 transition">
                <input type="checkbox" value="${a.id}" class="act-print-cb w-5 h-5 cursor-pointer text-blue-600 rounded focus:ring-blue-500" checked onchange="window.updatePrintCount()">
                <span class="text-sm font-medium text-slate-700">${title}</span>
            </label>`;
        }).join('');

        modal.innerHTML = `
            <div class="bg-white rounded-xl shadow-2xl w-[450px] max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
                <div class="p-5 border-b bg-slate-50 flex justify-between items-center">
                    <h3 class="font-bold text-lg text-slate-800">Выбор актов для печати</h3>
                    <button onclick="document.getElementById('print-modal').remove()" class="text-slate-400 hover:text-red-500 text-2xl font-bold leading-none transition">&times;</button>
                </div>
                <div class="p-5 flex-1 overflow-y-auto bg-slate-50/50">
                    <div class="mb-4 flex gap-2">
                        <button onclick="window.selectAllForPrint(true)" class="text-xs font-semibold bg-blue-100 text-blue-700 hover:bg-blue-200 px-3 py-2 rounded shadow-sm transition">Выбрать все</button>
                        <button onclick="window.selectAllForPrint(false)" class="text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 px-3 py-2 rounded shadow-sm transition">Снять все</button>
                    </div>
                    <div class="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm">
                        ${actsHtml || '<div class="p-4 text-center text-sm text-slate-500">Нет доступных актов</div>'}
                    </div>
                </div>
                <div class="p-5 border-t bg-white flex justify-between items-center">
                    <span class="text-sm font-bold text-blue-600" id="print-count">Выбрано: ${state.acts.length}</span>
                    <div class="flex gap-2">
                        <button onclick="document.getElementById('print-modal').remove()" class="px-5 py-2 bg-white border border-slate-300 hover:bg-slate-50 rounded text-sm font-medium transition text-slate-700">Отмена</button>
                        <button onclick="window.executePrintSelected()" class="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm font-medium transition shadow">Распечатать</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    };

    // Экстремально надежная логика печати только ВЫБРАННЫХ актов
    window.executePrintSelected = () => {
        const checkboxes = document.querySelectorAll('.act-print-cb:checked');
        const selectedIds = Array.from(checkboxes).map(cb => parseInt(cb.value));
        
        if (selectedIds.length === 0) {
            alert('Пожалуйста, выберите хотя бы один акт для печати!');
            return;
        }

        document.getElementById('print-modal').remove();
        
        // Фильтруем акты по выбранным ID
        const actsToPrint = state.acts.filter(a => selectedIds.includes(a.id));

        let pc = document.getElementById('print-all-container');
        if (!pc) {
            pc = document.createElement('div');
            pc.id = 'print-all-container';
            document.body.appendChild(pc);
        }
        
        pc.innerHTML = '';
        pc.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; z-index: 99999; background: white; display: block;';

        actsToPrint.forEach((a, i) => {
            let actType = state.config.act_type || 'D';
            let op = document.getElementById('template-' + actType) 
                  || document.getElementById('a4-page') 
                  || document.querySelector('.aosr-page');
            
            if (!op) return;

            let cl = op.cloneNode(true);
            cl.removeAttribute('id');
            cl.classList.remove('hidden', 'panel-hidden');
            cl.style.display = 'block';

            let comb = {...state.config, ...a};
            cl.querySelectorAll('[data-output]').forEach(el => {
                let k = el.dataset.output;
                let v = comb[k];
                if (['act_date', 'date_start', 'date_end'].includes(k)) {
                    v = v ? new Date(v).toLocaleDateString('ru-RU') : '';
                }
                el.textContent = v || '';
            });

            if (i < actsToPrint.length - 1) {
                cl.style.pageBreakAfter = 'always';
                cl.style.breakAfter = 'page';
            }
            pc.appendChild(cl);
        });

        // Скрываем остальной интерфейс
        const allChildren = Array.from(document.body.children);
        allChildren.forEach(child => {
            const tag = child.tagName.toLowerCase();
            if (tag !== 'script' && tag !== 'style' && tag !== 'link' && child.id !== 'print-all-container') {
                child.setAttribute('data-print-original-display', child.style.display);
                child.style.display = 'none';
            }
        });

        // Вызываем печать
        setTimeout(() => {
            window.print();
            
            // Возвращаем интерфейс
            allChildren.forEach(child => {
                const tag = child.tagName.toLowerCase();
                if (tag !== 'script' && tag !== 'style' && tag !== 'link' && child.id !== 'print-all-container') {
                    child.style.display = child.getAttribute('data-print-original-display') || '';
                }
            });
            
            pc.style.display = 'none';
            pc.innerHTML = '';
        }, 500);
    };

    // ==========================================
    // ЛОГИКА ЭКСПОРТА В WORD (.DOC)
    // ==========================================

    window.exportCurrentToWord = () => {
        let curAct = state.acts.find(a => a.id === state.currentActId);
        if (!curAct) return alert('Акт не найден');
        window.exportActsToWord([curAct]);
    };

    window.updateWordCount = () => {
        const count = document.querySelectorAll('.act-word-cb:checked').length;
        const countEl = document.getElementById('word-count');
        if(countEl) countEl.textContent = `Выбрано: ${count}`;
    };

    window.selectAllForWord = (isChecked) => {
        document.querySelectorAll('.act-word-cb').forEach(cb => cb.checked = isChecked);
        window.updateWordCount();
    };

    window.exportAllToWord = () => {
        let existing = document.getElementById('word-modal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'word-modal';
        modal.className = 'fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[999999] no-print';
        
        let actsHtml = state.acts.map(a => {
            let title = `Акт №${a.act_number || '?'}`; 
            if (a.custom_name) title += ` (${a.custom_name})`;
            return `<label class="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0 transition">
                <input type="checkbox" value="${a.id}" class="act-word-cb w-5 h-5 cursor-pointer text-blue-600 rounded focus:ring-blue-500" checked onchange="window.updateWordCount()">
                <span class="text-sm font-medium text-slate-700">${title}</span>
            </label>`;
        }).join('');

        modal.innerHTML = `
            <div class="bg-white rounded-xl shadow-2xl w-[450px] max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
                <div class="p-5 border-b bg-slate-50 flex justify-between items-center">
                    <h3 class="font-bold text-lg text-slate-800">Выбор актов для экспорта в Word</h3>
                    <button onclick="document.getElementById('word-modal').remove()" class="text-slate-400 hover:text-red-500 text-2xl font-bold leading-none transition">&times;</button>
                </div>
                <div class="p-5 flex-1 overflow-y-auto bg-slate-50/50">
                    <div class="mb-4 flex gap-2">
                        <button onclick="window.selectAllForWord(true)" class="text-xs font-semibold bg-blue-100 text-blue-700 hover:bg-blue-200 px-3 py-2 rounded shadow-sm transition">Выбрать все</button>
                        <button onclick="window.selectAllForWord(false)" class="text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 px-3 py-2 rounded shadow-sm transition">Снять все</button>
                    </div>
                    <div class="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm">
                        ${actsHtml || '<div class="p-4 text-center text-sm text-slate-500">Нет доступных актов</div>'}
                    </div>
                </div>
                <div class="p-5 border-t bg-white flex justify-between items-center">
                    <span class="text-sm font-bold text-blue-600" id="word-count">Выбрано: ${state.acts.length}</span>
                    <div class="flex gap-2">
                        <button onclick="document.getElementById('word-modal').remove()" class="px-5 py-2 bg-white border border-slate-300 hover:bg-slate-50 rounded text-sm font-medium transition text-slate-700">Отмена</button>
                        <button onclick="window.executeWordSelected()" class="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded text-sm font-medium transition shadow">Скачать Word</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    };

    window.executeWordSelected = () => {
        const checkboxes = document.querySelectorAll('.act-word-cb:checked');
        const selectedIds = Array.from(checkboxes).map(cb => parseInt(cb.value));
        
        if (selectedIds.length === 0) {
            alert('Пожалуйста, выберите хотя бы один акт для экспорта!');
            return;
        }

        document.getElementById('word-modal').remove();
        const actsToExport = state.acts.filter(a => selectedIds.includes(a.id));
        window.exportActsToWord(actsToExport);
    };

    window.exportActsToWord = (actsArray) => {
        if (!actsArray || actsArray.length === 0) return;

        let pagesHtml = '';

        actsArray.forEach((act, idx) => {
            let actType = state.config.act_type || 'D';
            let template = document.getElementById('template-' + actType);
            if (!template) return;

            let clone = template.cloneNode(true);
            clone.removeAttribute('id');
            clone.style.display = 'block';

            let comb = {...state.config, ...act};

            // 1. Заполняем данные и подготавливаем инлайн-подчеркивания для Word
            clone.querySelectorAll('[data-output]').forEach(el => {
                let k = el.dataset.output;
                let v = comb[k];
                if (['act_date', 'date_start', 'date_end'].includes(k)) {
                    v = formatDate(v);
                }
                
                if (['city', 'act_date', 'date_start', 'date_end', 'act_number'].includes(k)) {
                    let textVal = (v || '').trim();
                    let defaultSpaces = (k === 'date_start' || k === 'date_end') 
                        ? '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;' 
                        : '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;';
                    let formattedText = textVal ? `&nbsp;&nbsp;${textVal}&nbsp;&nbsp;` : defaultSpaces;
                    
                    let uEl = document.createElement('u');
                    uEl.style.textDecoration = 'underline';
                    uEl.style.fontFamily = '"Times New Roman"';
                    uEl.style.fontSize = '10pt';
                    uEl.innerHTML = formattedText;
                    
                    el.parentNode.replaceChild(uEl, el);
                } else {
                    el.textContent = v || '';
                }
            });

            // Корректируем явное выравнивание текста для MS Word
            clone.querySelectorAll('.text-right').forEach(el => { el.setAttribute('align', 'right'); el.style.textAlign = 'right'; });
            clone.querySelectorAll('.text-left').forEach(el => { el.setAttribute('align', 'left'); el.style.textAlign = 'left'; });
            clone.querySelectorAll('.text-center').forEach(el => { el.setAttribute('align', 'center'); el.style.textAlign = 'center'; });

            // 2. Преобразуем многострочные/однострочные .line-container в таблицы MSO
            clone.querySelectorAll('.line-container').forEach(lc => {
                let field = lc.querySelector('.line-field');
                let caption = lc.querySelector('.line-caption');
                let txt = field ? field.textContent.trim() : '';
                let cap = caption ? caption.textContent.trim() : '';
                
                let containerTable = document.createElement('div');
                containerTable.innerHTML = `
                    <table style="width:100%; border-collapse:collapse; margin-top:2pt; margin-bottom:1pt;">
                        <tr>
                            <td style="border-bottom:1.0pt solid #000000; text-align:center; font-family:'Times New Roman'; font-size:10pt; padding-bottom:1pt;">
                                ${txt ? txt : '&nbsp;'}
                            </td>
                        </tr>
                        ${cap ? `<tr>
                            <td style="text-align:center; font-family:'Times New Roman'; font-size:7.5pt; padding-top:1pt;">
                                ${cap}
                            </td>
                        </tr>` : ''}
                    </table>
                `;
                lc.parentNode.replaceChild(containerTable.firstElementChild, lc);
            });

            // 3. Преобразуем таблицу подписей в совместимый с Word вид (с нижними границами ячеек)
            clone.querySelectorAll('table').forEach(tbl => {
                if (tbl.textContent.includes('(подпись)')) {
                    let rows = tbl.querySelectorAll('tr');
                    let newTable = document.createElement('table');
                    newTable.setAttribute('style', 'width:100%; border-collapse:collapse; margin-top:4pt;');
                    
                    rows.forEach(r => {
                        let tds = r.querySelectorAll('td');
                        if (tds.length === 2) {
                            let roleText = tds[0].textContent.trim();
                            let signNameEl = tds[1].querySelector('[data-output]') || tds[1].querySelector('.border-b');
                            let nameVal = signNameEl ? signNameEl.textContent.trim() : '';
                            
                            let newRow = document.createElement('tr');
                            newRow.innerHTML = `
                                <td style="width:42%; vertical-align:bottom; font-family:'Times New Roman'; font-size:9.5pt; padding-bottom:2pt;">
                                    ${roleText}
                                </td>
                                <td style="width:58%; vertical-align:bottom; padding-bottom:2pt;">
                                    <table style="width:100%; border-collapse:collapse;">
                                        <tr>
                                            <td style="width:38%; border-bottom:1.0pt solid #000000; text-align:center; font-size:9.5pt;">&nbsp;</td>
                                            <td style="width:4%;">&nbsp;</td>
                                            <td style="width:58%; border-bottom:1.0pt solid #000000; text-align:center; font-family:'Times New Roman'; font-size:9.5pt;">
                                                ${nameVal ? nameVal : '&nbsp;'}
                                            </td>
                                        </tr>
                                        <tr>
                                            <td style="text-align:center; font-family:'Times New Roman'; font-size:7pt;">(подпись)</td>
                                            <td></td>
                                            <td style="text-align:center; font-family:'Times New Roman'; font-size:7pt;">(Ф.И.О.)</td>
                                        </tr>
                                    </table>
                                </td>
                            `;
                            newTable.appendChild(newRow);
                        }
                    });
                    tbl.parentNode.replaceChild(newTable, tbl);
                }
            });

            let contentInner = clone.innerHTML;
            if (idx > 0) {
                pagesHtml += '<br clear="all" style="page-break-before:always; mso-break-type:page-break" />';
            }
            pagesHtml += `<div class="Section1">${contentInner}</div>`;
        });

        let fullDocHtml = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
<meta charset='utf-8'>
<title>Акт АОСР</title>
<!--[if gte mso 9]>
<xml>
<w:WordDocument>
<w:View>Print</w:View>
<w:Zoom>100</w:Zoom>
<w:DoNotOptimizeForBrowser/>
</w:WordDocument>
</xml>
<![endif]-->
<style>
    @page Section1 {
        size: 210mm 297mm;
        margin: 8mm 12mm 10mm 12mm;
        mso-header-margin: 35.4pt;
        mso-footer-margin: 35.4pt;
        mso-paper-source: 0;
    }
    div.Section1 { page: Section1; font-family: 'Times New Roman', Times, serif; font-size: 10pt; line-height: 1.12; color: #000000; }
    p, div, span, td, th { font-family: 'Times New Roman', Times, serif; font-size: 10pt; color: #000000; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .text-justify { text-align: justify; }
    .font-bold { font-weight: bold; }
    .uppercase { text-transform: uppercase; }
    .border-b { border-bottom: 1pt solid #000000; }
    .inline-block { display: inline-block; }
    table { width: 100%; border-collapse: collapse; margin-top: 3pt; }
    td { vertical-align: bottom; }
    u { text-decoration: underline; }
</style>
</head>
<body>
${pagesHtml}
</body>
</html>`;

        let blob = new Blob(['\ufeff' + fullDocHtml], { type: 'application/msword' });
        let fileName = actsArray.length === 1 
            ? `Акт_№${actsArray[0].act_number || 1}_АОСР.doc` 
            : `Акты_АОСР_${actsArray.length}_шт.doc`;

        let link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
    };

    // ==========================================
    // ИНСТРУКЦИЯ И ФИШКИ ГЕНЕРАТОРА АОСР
    // ==========================================

    window.showGuideModal = () => {
        let existing = document.getElementById('guide-modal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'guide-modal';
        modal.className = 'fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[999999] no-print';

        modal.innerHTML = `
            <div class="bg-white rounded-xl shadow-2xl w-[620px] max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
                <div class="p-5 border-b bg-amber-50 flex justify-between items-center border-amber-100">
                    <h3 class="font-bold text-lg text-amber-900 flex items-center gap-2">💡 Фишки и Инструкция по генератору АОСР</h3>
                    <button onclick="document.getElementById('guide-modal').remove()" class="text-slate-400 hover:text-red-500 text-2xl font-bold leading-none transition">&times;</button>
                </div>
                <div class="p-5 flex-1 overflow-y-auto space-y-4 text-slate-700 text-sm">
                    
                    <div class="border border-blue-100 bg-blue-50/50 p-3.5 rounded-lg">
                        <h4 class="font-bold text-blue-900 flex items-center gap-2 text-base mb-1">🔁 Авто-перенос последующих работ в следующий акт</h4>
                        <p class="text-slate-600 text-xs leading-relaxed">
                            Под полем <b>«Разрешаются работы по:»</b> поставьте галочку <code>☑ Переносить эти работы в п.1 следующего акта</code>. При нажатии кнопки <b>«+ Акт»</b> наименование разрешенных работ автоматически станет пунктом <b>1. Работы</b> в новом акте.
                        </p>
                    </div>

                    <div class="border border-sky-100 bg-sky-50/50 p-3.5 rounded-lg">
                        <h4 class="font-bold text-sky-900 flex items-center gap-2 text-base mb-1">📥 Просмотрщик PDF (Импорт и просмотр)</h4>
                        <p class="text-slate-600 text-xs leading-relaxed">
                            Нажмите кнопку <b>«Импорт PDF»</b> в верхней части панели «Настройка», чтобы загрузить любой PDF-файл. Документ откроется во встроенном просмотрщике прямо рядом с актом для быстрого просмотра и сверки данных.
                        </p>
                    </div>

                    <div class="border border-indigo-100 bg-indigo-50/50 p-3.5 rounded-lg">
                        <h4 class="font-bold text-indigo-900 flex items-center gap-2 text-base mb-1">📝 Экспорт в Microsoft Word (.doc)</h4>
                        <p class="text-slate-600 text-xs leading-relaxed">
                            Кнопки <b>«Word (Текущий)»</b> и <b>«Word (Все)»</b> скачивают акты в настоящем формате Word. Сохраняются шрифты Times New Roman, выравнивание, сплошные подчеркивания и графы подписей с Ф.И.О.
                        </p>
                    </div>

                    <div class="border border-green-100 bg-green-50/50 p-3.5 rounded-lg">
                        <h4 class="font-bold text-green-900 flex items-center gap-2 text-base mb-1">📄 Печать в PDF (1 страница А4)</h4>
                        <p class="text-slate-600 text-xs leading-relaxed">
                            Все акты жестко оптимизированы под стандартный лист А4 по нормативам СН РК 1.03-00-2022. Используйте кнопки <b>«PDF (Текущий)»</b> или <b>«PDF (Все)»</b> для вывода на печать или сохранения в PDF.
                        </p>
                    </div>

                    <div class="border border-red-100 bg-red-50/50 p-3.5 rounded-lg">
                        <h4 class="font-bold text-red-900 flex items-center gap-2 text-base mb-1">🗑️ Массовое удаление актов (пачкой)</h4>
                        <p class="text-slate-600 text-xs leading-relaxed">
                            Нажмите кнопку <b>«🗑️ Удалить акты (пачкой)»</b> в левом меню, чтобы отметить сразу несколько актов галочками и быстро очистить список от ненужных актов за один клик.
                        </p>
                    </div>

                    <div class="border border-slate-200 bg-white p-3.5 rounded-lg shadow-sm">
                        <h4 class="font-bold text-slate-800 flex items-center gap-2 text-base mb-1">✍️ ФИО членов комиссии под подписью</h4>
                        <p class="text-slate-600 text-xs leading-relaxed">
                            В левой панели в блоке <b>«ФИО для подписи (внизу акта)»</b> укажите фамилии подрядчика, технадзора и авторского надзора. Они автоматически подставятся над чертой <code>(Ф.И.О.)</code> в нижней таблице акта.
                        </p>
                    </div>

                    <div class="border border-slate-200 bg-white p-3.5 rounded-lg shadow-sm">
                        <h4 class="font-bold text-slate-800 flex items-center gap-2 text-base mb-1">📁 Папки и Дерево актов</h4>
                        <p class="text-slate-600 text-xs leading-relaxed">
                            Группируйте акты по папкам (напр. «1 этаж», «Блок А»). Акты и папки можно перетаскивать мышкой (Drag & Drop) прямо в списке.
                        </p>
                    </div>

                </div>
                <div class="p-4 border-t bg-slate-50 flex justify-end">
                    <button onclick="document.getElementById('guide-modal').remove()" class="px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded text-sm font-bold transition shadow">Понятно</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    };

    const updateClData = (c, a) => { let comb = {...state.config, ...a}; c.querySelectorAll('[data-output]').forEach(el => { let k = el.dataset.output; let v = comb[k]; if(['act_date','date_start','date_end'].includes(k)) v = formatDate(v); el.textContent = v||''; }); };

    init();
});