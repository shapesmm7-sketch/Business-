import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ClipboardPaste,
  Edit3,
  FolderPlus,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Customer } from '../../types';
import {
  GMAIL_GROUP_COLORS,
  GmailContact,
  GmailEmailGroup,
  GmailMarketingService,
  isValidEmail,
  parseBulkEmails,
  parseContactsCsv,
} from '../../services/gmailMarketingService';
import { ConfirmActionModal } from '../ConfirmActionModal';

interface GmailGroupsTabProps {
  groupsMeta: GmailEmailGroup[];
  contacts: GmailContact[];
  customers: Customer[];
  onGroupsChange: (groups: GmailEmailGroup[]) => void;
  onContactsChange: (contacts: GmailContact[]) => void;
  onEmailGroup: (groupName: string) => void;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500/40';
const labelCls = 'block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtnCls =
  'px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';
const secondaryBtnCls =
  'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';

export const GmailGroupsTab: React.FC<GmailGroupsTabProps> = ({
  groupsMeta,
  contacts,
  customers,
  onGroupsChange,
  onContactsChange,
  onEmailGroup,
  onBanner,
}) => {
  // Create / Edit form (closed by default, closes immediately on save)
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(GMAIL_GROUP_COLORS[0]);
  const [highlightedGroup, setHighlightedGroup] = useState<string | null>(null);

  // Opened group detail view
  const [openGroupName, setOpenGroupName] = useState<string | null>(null);
  const [showAddRecipients, setShowAddRecipients] = useState(false);
  const [addMode, setAddMode] = useState<'paste' | 'existing' | null>(null);
  const [pasteRaw, setPasteRaw] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [groupListSearch, setGroupListSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState<GmailEmailGroup | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Combine saved group metadata with any group names that already exist on contacts
  const allGroups = useMemo(() => {
    const byName = new Map<
      string,
      { meta?: GmailEmailGroup; name: string; color: string; count: number }
    >();
    byName.set('general', { name: 'General', color: '#475569', count: 0 });
    for (const g of groupsMeta) {
      byName.set(g.name.toLowerCase(), {
        meta: g,
        name: g.name,
        color: g.color || '#E11D48',
        count: 0,
      });
    }
    for (const c of contacts) {
      const gn = (c.group || 'General').trim() || 'General';
      const key = gn.toLowerCase();
      const existing = byName.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        byName.set(key, { name: gn, color: '#0891B2', count: 1 });
      }
    }
    return Array.from(byName.values()).sort((a, b) =>
      a.name === 'General' ? -1 : b.name === 'General' ? 1 : a.name.localeCompare(b.name)
    );
  }, [groupsMeta, contacts]);

  const activeGroup = useMemo(
    () =>
      openGroupName
        ? allGroups.find((g) => g.name.toLowerCase() === openGroupName.toLowerCase()) || null
        : null,
    [allGroups, openGroupName]
  );

  const activeGroupContacts = useMemo(() => {
    if (!activeGroup) return [];
    const targetKey = activeGroup.name.toLowerCase();
    const q = groupListSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      const inGroup = (c.group || 'General').trim().toLowerCase() === targetKey;
      if (!inGroup) return false;
      if (!q) return true;
      return `${c.email} ${c.name || ''}`.toLowerCase().includes(q);
    });
  }, [contacts, activeGroup, groupListSearch]);

  const otherSavedContacts = useMemo(() => {
    if (!activeGroup) return [];
    const targetKey = activeGroup.name.toLowerCase();
    const q = memberSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      const alreadyIn = (c.group || 'General').trim().toLowerCase() === targetKey;
      if (alreadyIn) return false;
      if (!q) return true;
      return `${c.email} ${c.name || ''} ${c.group || ''}`.toLowerCase().includes(q);
    });
  }, [contacts, activeGroup, memberSearch]);

  const parsedPaste = useMemo(() => parseBulkEmails(pasteRaw), [pasteRaw]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setColor(GMAIL_GROUP_COLORS[groupsMeta.length % GMAIL_GROUP_COLORS.length]);
  };

  const handleSaveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const res = GmailMarketingService.upsertGroup({
      id: editingId || undefined,
      name: trimmedName,
      description,
      color,
    });
    if (res.error) {
      onBanner('error', res.error);
      return;
    }
    onGroupsChange(res.groups);
    onContactsChange(res.contacts);
    onBanner(
      'success',
      editingId ? `Group "${trimmedName}" updated.` : `Group "${trimmedName}" created.`
    );
    if (editingId && activeGroup) {
      setOpenGroupName(trimmedName);
    } else {
      setOpenGroupName(null);
      setHighlightedGroup(trimmedName);
    }
    resetForm();
    setShowCreateForm(false);
  };

  const handleEdit = (g: GmailEmailGroup) => {
    setEditingId(g.id);
    setName(g.name);
    setDescription(g.description || '');
    setColor(g.color || GMAIL_GROUP_COLORS[0]);
    setShowCreateForm(true);
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const res = GmailMarketingService.deleteGroup(pendingDelete.id);
    onGroupsChange(res.groups);
    onContactsChange(res.contacts);
    if (openGroupName?.toLowerCase() === pendingDelete.name.toLowerCase()) {
      setOpenGroupName(null);
      setShowAddRecipients(false);
      setAddMode(null);
    }
    onBanner(
      'info',
      `Deleted group "${pendingDelete.name}". Its contacts were moved to General.`
    );
    setPendingDelete(null);
  };

  /** Adds new emails directly into targetGroup and moves any already-saved matching emails into targetGroup. */
  const addOrAssignEmailsToGroup = (
    items: Array<{ email: string; name?: string; source?: GmailContact['source'] }>,
    targetGroup: string
  ) => {
    const existing = GmailMarketingService.loadContacts();
    const byEmail = new Map(existing.map((c) => [c.email.toLowerCase(), c]));
    const toAdd: Array<{
      email: string;
      name?: string;
      group: string;
      source?: GmailContact['source'];
    }> = [];
    const idsToMove: string[] = [];
    let alreadyInGroup = 0;
    const seenBatch = new Set<string>();

    for (const item of items) {
      const email = String(item.email || '').trim().toLowerCase();
      if (!isValidEmail(email) || seenBatch.has(email)) continue;
      seenBatch.add(email);
      const found = byEmail.get(email);
      if (found) {
        if ((found.group || 'General').toLowerCase() === targetGroup.toLowerCase()) {
          alreadyInGroup += 1;
        } else {
          idsToMove.push(found.id);
        }
      } else {
        toAdd.push({
          email,
          name: item.name,
          group: targetGroup,
          source: item.source || 'manual',
        });
      }
    }

    let latest = existing;
    if (toAdd.length > 0) {
      latest = GmailMarketingService.addContacts(toAdd).contacts;
    }
    if (idsToMove.length > 0) {
      latest = GmailMarketingService.assignContactsToGroup(idsToMove, targetGroup);
    }
    onContactsChange(latest);
    return { added: toAdd.length, moved: idsToMove.length, alreadyInGroup };
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    if (parsedPaste.valid.length === 0) {
      onBanner('error', 'Paste at least one valid email address.');
      return;
    }
    const { added, moved, alreadyInGroup } = addOrAssignEmailsToGroup(
      parsedPaste.valid.map((p) => ({ email: p.email, name: p.name, source: 'paste' as const })),
      activeGroup.name
    );
    setPasteRaw('');
    setAddMode(null);
    const parts: string[] = [];
    if (added > 0) parts.push(`added ${added}`);
    if (moved > 0) parts.push(`moved ${moved}`);
    const summary =
      parts.length > 0
        ? `${parts.join(' and ')} email${added + moved === 1 ? '' : 's'} to "${activeGroup.name}"`
        : `All pasted emails are already in "${activeGroup.name}"`;
    onBanner(
      added + moved > 0 ? 'success' : 'info',
      `${summary}${alreadyInGroup > 0 && parts.length > 0 ? ` (${alreadyInGroup} already here)` : ''}.`
    );
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeGroup) return;
    try {
      const text = await file.text();
      const parsed = parseContactsCsv(text, activeGroup.name);
      if (parsed.valid.length === 0) {
        onBanner('error', 'No valid email addresses were found in that CSV file.');
        return;
      }
      const { added, moved, alreadyInGroup } = addOrAssignEmailsToGroup(
        parsed.valid.map((r) => ({ email: r.email, name: r.name, source: 'csv' as const })),
        activeGroup.name
      );
      setAddMode(null);
      const total = added + moved;
      onBanner(
        total > 0 ? 'success' : 'info',
        total > 0
          ? `Imported ${total} email${total === 1 ? '' : 's'} from CSV into "${activeGroup.name}"${
              alreadyInGroup > 0 ? ` (${alreadyInGroup} already here)` : ''
            }.`
          : `All ${alreadyInGroup} emails in that CSV are already in "${activeGroup.name}".`
      );
    } catch {
      onBanner('error', 'Could not read that CSV file. Please try again.');
    }
  };

  const handlePullFromCustomers = () => {
    if (!activeGroup) return;
    const validCustomers = customers
      .filter((c) => c.email && isValidEmail(c.email))
      .map((c) => ({ email: c.email!, name: c.name, source: 'customer' as const }));
    if (validCustomers.length === 0) {
      onBanner('info', 'No saved customers have an email address yet.');
      return;
    }
    const { added, moved, alreadyInGroup } = addOrAssignEmailsToGroup(
      validCustomers,
      activeGroup.name
    );
    const total = added + moved;
    onBanner(
      total > 0 ? 'success' : 'info',
      total > 0
        ? `Pulled ${total} customer email${total === 1 ? '' : 's'} into "${activeGroup.name}"${
            alreadyInGroup > 0 ? ` (${alreadyInGroup} already here)` : ''
          }.`
        : `All ${alreadyInGroup} customer emails are already in "${activeGroup.name}".`
    );
  };

  const handleRemoveFromGroup = (contact: GmailContact) => {
    if (!activeGroup) return;
    if (activeGroup.name === 'General') {
      const next = GmailMarketingService.deleteContacts([contact.id]);
      onContactsChange(next);
      onBanner('info', `Removed ${contact.email} from General.`);
    } else {
      const next = GmailMarketingService.assignContactsToGroup([contact.id], 'General');
      onContactsChange(next);
      onBanner('info', `Removed ${contact.email} from "${activeGroup.name}".`);
    }
  };

  const handleAssignExisting = (contact: GmailContact) => {
    if (!activeGroup) return;
    const next = GmailMarketingService.assignContactsToGroup([contact.id], activeGroup.name);
    onContactsChange(next);
  };

  const openGroup = (groupName: string) => {
    setOpenGroupName(groupName);
    setHighlightedGroup(null);
    setShowAddRecipients(false);
    setAddMode(null);
    setPasteRaw('');
    setMemberSearch('');
    setGroupListSearch('');
  };

  // Create / Edit Form block (shared so it can also appear when editing inside an opened group)
  const renderFormCard = () => (
    <div className="bg-white dark:bg-slate-900 border-2 border-rose-500/30 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <FolderPlus className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            {editingId ? 'Edit Email Group' : 'Create Email Group'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowCreateForm(false);
          }}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Close form"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSaveGroup} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-5">
          <label className={labelCls}>Group Name *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Weekend Shoppers"
            className={inputCls}
            autoFocus
          />
        </div>
        <div className="sm:col-span-4">
          <label className={labelCls}>Description (Optional)</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short note (optional)"
            className={inputCls}
          />
        </div>
        <div className="sm:col-span-3">
          <label className={labelCls}>Color</label>
          <div className="flex items-center gap-1 h-[34px]">
            {GMAIL_GROUP_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                aria-label={`Choose color ${hex}`}
                className={`w-5 h-5 rounded-full cursor-pointer transition ${
                  color === hex
                    ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110'
                    : 'opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
        <div className="sm:col-span-12 flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowCreateForm(false);
            }}
            className={secondaryBtnCls}
          >
            Cancel
          </button>
          <button type="submit" className={primaryBtnCls}>
            {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{editingId ? 'Save Changes' : 'Create & Save Group'}</span>
          </button>
        </div>
      </form>
    </div>
  );

  // VIEW 1: OPENED GROUP DETAIL VIEW
  if (activeGroup) {
    return (
      <div className="space-y-4">
        <input
          ref={csvInputRef}
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={handleCsvFileChange}
          className="hidden"
        />

        {showCreateForm && editingId && renderFormCard()}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setOpenGroupName(null);
                  setShowAddRecipients(false);
                  setAddMode(null);
                }}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                aria-label="Back to Groups"
              >
                <ArrowLeft className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              </button>
              <span
                className="w-3.5 h-3.5 rounded-full shrink-0"
                style={{ backgroundColor: activeGroup.color }}
              />
              <div className="min-w-0">
                <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                  {activeGroup.name}
                </h3>
                <div className="text-[11px] text-slate-500">
                  {activeGroup.count} recipient email{activeGroup.count === 1 ? '' : 's'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onEmailGroup(activeGroup.name)}
                className={primaryBtnCls}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Email Group</span>
              </button>
              {activeGroup.meta && (
                <>
                  <button
                    type="button"
                    onClick={() => handleEdit(activeGroup.meta!)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label={`Edit ${activeGroup.name}`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(activeGroup.meta!)}
                    className="p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    aria-label={`Delete ${activeGroup.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Add Recipient Emails Button & Options */}
          <div className="space-y-3">
            <button
              type="button"
              id="btn-group-add-recipients"
              onClick={() => {
                setShowAddRecipients((prev) => {
                  const next = !prev;
                  if (!next) setAddMode(null);
                  return next;
                });
              }}
              className={showAddRecipients ? secondaryBtnCls : `${primaryBtnCls} w-full sm:w-auto`}
            >
              {showAddRecipients ? (
                <>
                  <X className="w-3.5 h-3.5" />
                  <span>Close Add Options</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Recipient Emails</span>
                </>
              )}
            </button>

            {showAddRecipients && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setAddMode((prev) => (prev === 'paste' ? null : 'paste'))}
                    className={addMode === 'paste' ? primaryBtnCls : secondaryBtnCls}
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>Paste Many Emails</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className={secondaryBtnCls}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePullFromCustomers}
                    className={secondaryBtnCls}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Pull from Customers</span>
                  </button>
                  {otherSavedContacts.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setAddMode((prev) => (prev === 'existing' ? null : 'existing'))
                      }
                      className={addMode === 'existing' ? primaryBtnCls : secondaryBtnCls}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Pick Saved ({otherSavedContacts.length})</span>
                    </button>
                  )}
                </div>

                {addMode === 'paste' && (
                  <form onSubmit={handlePasteSubmit} className="space-y-2">
                    <label className={labelCls}>
                      Paste emails (one per line, or separated by commas / spaces)
                    </label>
                    <textarea
                      rows={4}
                      value={pasteRaw}
                      onChange={(e) => setPasteRaw(e.target.value)}
                      placeholder={'jane@example.com\njohn@example.com, sales@shop.com'}
                      className={inputCls}
                      autoFocus
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        {parsedPaste.valid.length} valid email
                        {parsedPaste.valid.length === 1 ? '' : 's'} detected
                        {parsedPaste.invalid.length > 0
                          ? ` · ${parsedPaste.invalid.length} skipped`
                          : ''}
                      </span>
                      <button
                        type="submit"
                        disabled={parsedPaste.valid.length === 0}
                        className={primaryBtnCls}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add to {activeGroup.name}</span>
                      </button>
                    </div>
                  </form>
                )}

                {addMode === 'existing' && (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Search saved contacts..."
                        className={`${inputCls} pl-8`}
                      />
                    </div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl">
                      {otherSavedContacts.length === 0 ? (
                        <p className="text-xs text-slate-500 text-center py-3">
                          No matching saved contacts outside this group.
                        </p>
                      ) : (
                        otherSavedContacts.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between gap-2 p-2.5"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {c.email}
                              </div>
                              <div className="text-[10.5px] text-slate-500 truncate">
                                {c.name || 'No name'} · {c.group || 'General'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAssignExisting(c)}
                              className={`${secondaryBtnCls} py-1 px-2.5 text-[11px] shrink-0`}
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Group Members List */}
          <div className="space-y-2">
            {activeGroup.count > 5 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={groupListSearch}
                  onChange={(e) => setGroupListSearch(e.target.value)}
                  placeholder={`Search emails in ${activeGroup.name}...`}
                  className={`${inputCls} pl-8`}
                />
              </div>
            )}

            {activeGroupContacts.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                No recipient emails in <strong>{activeGroup.name}</strong> yet. Tap{' '}
                <strong>Add Recipient Emails</strong> above to paste emails, upload a CSV, or pull from customers.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl max-h-80 overflow-y-auto">
                {activeGroupContacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {c.email}
                      </div>
                      {c.name && (
                        <div className="text-[10.5px] text-slate-500 truncate">{c.name}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFromGroup(c)}
                      className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <ConfirmActionModal
          open={Boolean(pendingDelete)}
          title={`Delete group "${pendingDelete?.name}"?`}
          message="Your saved email addresses will NOT be deleted — they will simply be moved to the General group."
          confirmLabel="Delete Group"
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      </div>
    );
  }

  // VIEW 2: SIMPLE GROUPS LIST (NAME ONLY PER CARD)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <FolderPlus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Email Groups</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tap any group name to add recipient emails or send to it.
            </p>
          </div>
        </div>

        {!showCreateForm && (
          <button
            type="button"
            id="btn-open-create-group"
            onClick={() => {
              resetForm();
              setShowCreateForm(true);
            }}
            className={primaryBtnCls}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Group</span>
          </button>
        )}
      </div>

      {showCreateForm && renderFormCard()}

      <div className="space-y-2">
        {allGroups.map((g) => {
          const isHighlighted =
            highlightedGroup && highlightedGroup.toLowerCase() === g.name.toLowerCase();
          return (
            <button
              key={g.name}
              type="button"
              onClick={() => openGroup(g.name)}
              className={`w-full text-left bg-white dark:bg-slate-900 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition hover:border-rose-400 dark:hover:border-rose-500 border ${
                isHighlighted
                  ? 'border-rose-500 ring-2 ring-rose-500/20'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: g.color }}
                />
                <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                  {g.name}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  {g.count}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          );
        })}
      </div>

      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title={`Delete group "${pendingDelete?.name}"?`}
        message="Your saved email addresses will NOT be deleted — they will simply be moved to the General group."
        confirmLabel="Delete Group"
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
