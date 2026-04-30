document.addEventListener('DOMContentLoaded', () => {
    let state = {
        // ИСПРАВЛЕНО: Город теперь пустой по умолчанию
        config: { city: '', object_name: '', contractor_rep: '', tech_super_rep: '', author_super_rep: '', other_reps: '', contractor_org: '' },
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
            // ИСПРАВЛЕНО: Дата при создании первого акта теперь пустая
            state.acts.push({ id: Date.now(), folderId: null, act_number: '1', custom_name: '', act_date: '', deviations: 'Отсутствуют' });
        }
        if (!state.currentActId && state.acts.length > 0) state.currentActId = state.acts[0].id;
        applyUIState(); initResizers(); renderActsList(); fillForm(); syncPreview();
    };

    const save = () => localStorage.setItem('aosr_v16_final', JSON.stringify(state));

    const applyUIState = () => {
        const s = document.getElementById('sidebar-panel'), f = document.getElementById('form-panel'), p = document.getElementById('pdf-section');
        s.style.width = state.ui.sidebarWidth + 'px'; f.style.width = state.ui.formWidth + 'px'; p.style.width = state.ui.pdfWidth + 'px';
        s.classList.toggle('panel-hidden', !state.ui.sidebarOpen);
        document.getElementById('resizer-sidebar').classList.toggle('panel-hidden', !state.ui.sidebarOpen);
        f.classList.toggle('panel-hidden', !state.ui.formOpen);
        document.getElementById('resizer-form').classList.toggle('panel-hidden', !state.ui.formOpen);
    };

    window.toggleSidebar = () => { state.ui.sidebarOpen = !state.ui.sidebarOpen; applyUIState(); save(); };
    window.toggleForm = () => { state.ui.formOpen = !state.ui.formOpen; applyUIState(); save(); };

    window.clearAllFields = () => {
        if (confirm('Очистить ВСЕ поля (настройки и данные текущего акта)?')) {
            state.config = { city: '', object_name: '', contractor_rep: '', tech_super_rep: '', author_super_rep: '', other_reps: '', contractor_org: '' };
            const act = state.acts.find(a => a.id === state.currentActId);
            if (act) {
                act.act_number = ''; act.act_date = ''; act.work_name = ''; act.project_doc = '';
                act.materials = ''; act.additional_docs = ''; act.deviations = 'Отсутствуют';
                act.date_start = ''; act.date_end = ''; act.next_work = '';
            }
            fillForm(); syncPreview(); save(); renderActsList();
        }
    };

    const initResizers = () => {
        const setup = (rId, pId, rev = false) => {
            const r = document.getElementById(rId), p = document.getElementById(pId);
            r.onmousedown = (e) => {
                let startX = e.clientX, startW = p.offsetWidth;
                document.onmousemove = (me) => {
                    let nw = rev ? startW - (me.clientX - startX) : startW + (me.clientX - startX);
                    if (nw > 150 && nw < 900) { p.style.width = nw + 'px'; if(pId==='sidebar-panel') state.ui.sidebarWidth=nw; if(pId==='form-panel') state.ui.formWidth=nw; if(pId==='pdf-section') state.ui.pdfWidth=nw; }
                };
                document.onmouseup = () => { document.onmousemove = null; save(); };
            };
        };
        setup('resizer-sidebar', 'sidebar-panel'); setup('resizer-form', 'form-panel'); setup('resizer-pdf', 'pdf-section', true);
    };

    const renderActsList = () => {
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

    window.renameFolder = (id) => { const folder = state.folders.find(f => f.id === id); if (!folder) return; const newName = prompt('Новое имя:', folder.name); if (newName) { folder.name = newName.trim(); save(); renderActsList(); } };
    window.renameAct = (id) => { const act = state.acts.find(a => a.id === id); if (!act) return; const newName = prompt('Имя акта:', act.custom_name || ''); if (newName !== null) { act.custom_name = newName.trim(); save(); renderActsList(); } };
    window.addSubFolder = (pid) => { let n = prompt('Имя подпапки:'); if(n){ state.folders.push({id:'f'+Date.now(), name:n, parentId:pid, isOpen:true}); save(); renderActsList(); } };
    document.getElementById('add-folder-btn').onclick = () => { let n = prompt('Имя папки:'); if(n){ state.folders.push({id:'f'+Date.now(), name:n, parentId:null, isOpen:true}); save(); renderActsList(); } };
    document.getElementById('add-act-btn').onclick = () => { 
        let cur = state.acts.find(a=>a.id===state.currentActId); 
        // ИСПРАВЛЕНО: При создании кнопки "+ Акт" дата тоже будет пустой
        state.acts.push({id:Date.now(), folderId:cur?cur.folderId:null, custom_name: '', act_number: (state.acts.length+1).toString(), act_date: '', deviations: 'Отсутствуют'}); 
        save(); renderActsList(); 
    };

    const fillForm = () => { let a = state.acts.find(x=>x.id===state.currentActId); if(!a) return; document.querySelectorAll('.config-field').forEach(i => i.value = state.config[i.name]||''); document.querySelectorAll('.act-field').forEach(i => i.value = a[i.name]||''); };
    const syncPreview = () => { let a = state.acts.find(x=>x.id===state.currentActId); let comb = {...state.config, ...a}; document.querySelectorAll('[data-output]').forEach(el => { let k = el.dataset.output; let v = comb[k]; if(['act_date','date_start','date_end'].includes(k)) v = formatDate(v); el.textContent = v||''; }); };
    form.oninput = (e) => { let {name, value, className} = e.target; if(className.includes('config')) state.config[name]=value; else state.acts.find(x=>x.id===state.currentActId)[name]=value; syncPreview(); save(); if(name==='act_number') renderActsList(); };

    const up = document.getElementById('pdf-upload'), ps = document.getElementById('pdf-section'), pi = document.getElementById('pdf-iframe'), pf = document.getElementById('pdf-filename'), rp = document.getElementById('resizer-pdf');
    if(up) up.onchange = (e) => { let f = e.target.files[0]; if(f && f.type === 'application/pdf'){ pi.src = URL.createObjectURL(f); pf.innerText = f.name; ps.style.display='flex'; ps.classList.remove('panel-hidden'); rp.style.display='block'; rp.classList.remove('panel-hidden'); } };
    window.closePdf = () => { ps.style.display='none'; ps.classList.add('panel-hidden'); rp.style.display='none'; rp.classList.add('panel-hidden'); pi.src=''; };

    window.printCurrentAct = () => { document.body.classList.remove('printing-all'); window.print(); };
    window.printAllActs = () => {
        const pc = document.getElementById('print-all-container'); pc.innerHTML = ''; let op = document.getElementById('a4-page');
        state.acts.forEach((a, i) => { let cl = op.cloneNode(true); cl.removeAttribute('id'); updateClData(cl, a); if(i<state.acts.length-1) cl.classList.add('page-break'); pc.appendChild(cl); });
        document.body.classList.add('printing-all'); window.print(); document.body.classList.remove('printing-all');
    };
    const updateClData = (c, a) => { let comb = {...state.config, ...a}; c.querySelectorAll('[data-output]').forEach(el => { let k = el.dataset.output; let v = comb[k]; if(['act_date','date_start','date_end'].includes(k)) v = formatDate(v); el.textContent = v||''; }); };

    init();
});
