import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Pencil, Plus, RotateCcw, Search, UserCheck, UserMinus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { MemberFormDialog } from '../components/members/MemberFormDialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { formatDateDisplay } from '../lib/dates';
import { getSupabaseClient } from '../lib/supabase';
import { cn, getInitials } from '../lib/utils';
import type { MemberRecord } from '../types/database';

type StatusFilter = 'active' | 'inactive' | 'all';

export function MembersPage() {
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');

  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);

  const [confirmMember, setConfirmMember] = useState<MemberRecord | null>(null);
  const [togglingStatus, setTogglingStatus] = useState<boolean>(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error: fetchError } = await supabase
        .from('members')
        .select('*')
        .order('created_at', { ascending: false });

      if (fetchError) {
        throw new Error(fetchError.message);
      }

      setMembers(data ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load members.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    for (const member of members) {
      if (member.is_active) active += 1;
      else inactive += 1;
    }
    return { active, inactive, all: members.length };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((member) => {
      if (statusFilter === 'active' && !member.is_active) return false;
      if (statusFilter === 'inactive' && member.is_active) return false;
      if (!q) return true;
      return (
        member.full_name.toLowerCase().includes(q) ||
        member.phone.toLowerCase().includes(q)
      );
    });
  }, [members, searchQuery, statusFilter]);

  const handleAddClick = () => {
    setEditingMember(null);
    setFormOpen(true);
  };

  const handleEditClick = (member: MemberRecord) => {
    setEditingMember(member);
    setFormOpen(true);
  };

  const handleConfirmToggleActive = async () => {
    if (!confirmMember || togglingStatus) return;
    setTogglingStatus(true);
    const nextActive = !confirmMember.is_active;

    try {
      const supabase = getSupabaseClient();
      const { error: updateError } = await supabase
        .from('members')
        .update({ is_active: nextActive })
        .eq('id', confirmMember.id);

      if (updateError) {
        throw new Error(updateError.message);
      }

      toast.success(
        nextActive
          ? `${confirmMember.full_name} reactivated`
          : `${confirmMember.full_name} deactivated`,
      );
      setConfirmMember(null);
      await loadMembers();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not update member status.';
      toast.error(message);
    } finally {
      setTogglingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-foreground">
            Members
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage member profiles. Deactivating preserves all membership and payment history.
          </p>
        </div>
        <Button type="button" onClick={handleAddClick} className="min-h-[44px] sm:min-h-[40px]">
          <Plus className="h-4 w-4 shrink-0" />
          <span>Add Member</span>
        </Button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name or phone..."
            className="pl-9"
            aria-label="Search members by name or phone"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-secondary p-1 self-start sm:self-auto">
          {(
            [
              { key: 'active', label: `Active (${counts.active})` },
              { key: 'inactive', label: `Inactive (${counts.inactive})` },
              { key: 'all', label: `All (${counts.all})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums min-h-[34px]',
                statusFilter === tab.key
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <Card className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Failed to load members</p>
                <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadMembers()}>
              <RotateCcw className="h-4 w-4" />
              <span>Retry</span>
            </Button>
          </div>
        </Card>
      )}

      {/* Loading Skeleton */}
      {loading && !error && (
        <Card className="overflow-hidden">
          <div className="divide-y divide-border">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between px-4 py-4 animate-pulse">
                <div className="space-y-2">
                  <div className="h-4 w-40 rounded bg-secondary" />
                  <div className="h-3 w-56 rounded bg-secondary" />
                </div>
                <div className="h-8 w-24 rounded bg-secondary" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Empty State */}
      {!loading && !error && filteredMembers.length === 0 && (
        <Card className="p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-secondary text-muted-foreground mb-3">
            <Users className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {members.length === 0 ? 'No members yet' : 'No matching members'}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
            {members.length === 0
              ? 'Add your first gym member to start tracking memberships, payments, and attendance.'
              : 'Try clearing your search query or switching the active/inactive filter.'}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {members.length === 0 ? (
              <Button type="button" onClick={handleAddClick}>
                <Plus className="h-4 w-4" />
                <span>Add Member</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Reset Filters
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Populated Desktop Table & Mobile List */}
      {!loading && !error && filteredMembers.length > 0 && (
        <>
          {/* Desktop Table */}
          <Card className="hidden md:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Emergency Contact</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMembers.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-slate-200">
                          {getInitials(member.full_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-foreground truncate">{member.full_name}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            <span className="capitalize">{member.gender}</span>
                            {member.email ? ` · ${member.email}` : ''}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums whitespace-nowrap">
                      {member.phone}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {member.emergency_contact}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDateDisplay(member.joined_date)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 text-xs font-medium',
                          member.is_active ? 'text-emerald-400' : 'text-slate-400',
                        )}
                      >
                        {member.is_active ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <UserMinus className="h-3.5 w-3.5" />
                        )}
                        <span>{member.is_active ? 'Active' : 'Inactive'}</span>
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditClick(member)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmMember(member)}
                          className={
                            member.is_active
                              ? 'text-red-400 hover:text-red-300'
                              : 'text-emerald-400 hover:text-emerald-300'
                          }
                        >
                          {member.is_active ? (
                            <>
                              <UserMinus className="h-3.5 w-3.5" />
                              <span>Deactivate</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" />
                              <span>Reactivate</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {filteredMembers.map((member) => (
              <Card key={member.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground truncate">
                      {member.full_name}
                    </h3>
                    <p className="text-xs text-muted-foreground font-mono tabular-nums mt-0.5">
                      {member.phone}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'text-xs font-medium shrink-0',
                      member.is_active ? 'text-emerald-400' : 'text-slate-400',
                    )}
                  >
                    {member.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="text-xs text-muted-foreground space-y-1">
                  <p>
                    <span className="capitalize">{member.gender}</span> · Joined{' '}
                    <span className="tabular-nums">{formatDateDisplay(member.joined_date)}</span>
                  </p>
                  {member.email && <p className="truncate">{member.email}</p>}
                  <p className="font-mono tabular-nums">Emergency: {member.emergency_contact}</p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-border">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleEditClick(member)}
                    className="flex-1 min-h-[44px]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmMember(member)}
                    className={cn(
                      'flex-1 min-h-[44px]',
                      member.is_active
                        ? 'text-red-400 hover:text-red-300'
                        : 'text-emerald-400 hover:text-emerald-300',
                    )}
                  >
                    {member.is_active ? (
                      <>
                        <UserMinus className="h-3.5 w-3.5" />
                        <span>Deactivate</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Reactivate</span>
                      </>
                    )}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit Member Modal */}
      <MemberFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        member={editingMember}
        onSaved={() => void loadMembers()}
      />

      {/* Soft Delete / Reactivate Confirmation Dialog */}
      <AlertDialog
        open={confirmMember !== null}
        onOpenChange={(open) => !open && !togglingStatus && setConfirmMember(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmMember?.is_active ? 'Deactivate Member?' : 'Reactivate Member?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmMember?.is_active
                ? `${confirmMember.full_name} will be marked inactive and blocked from new check-ins or plan assignments. Existing payment and attendance records remain preserved.`
                : `${confirmMember?.full_name} will be marked active again and eligible for memberships and check-ins.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={togglingStatus}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={togglingStatus}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmToggleActive();
              }}
              className={
                confirmMember?.is_active
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
            >
              {togglingStatus
                ? 'Updating...'
                : confirmMember?.is_active
                  ? 'Deactivate'
                  : 'Reactivate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
