import { useMemo, useState } from 'react';
import type { Member } from '../types/genealogy';

export function useAppModals() {
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [confirmationProgressOpen, setConfirmationProgressOpen] = useState(false);
  const [lunarModalOpen, setLunarModalOpen] = useState(false);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [kinshipModalOpen, setKinshipModalOpen] = useState(false);
  const [kinshipInitialMember, setKinshipInitialMember] = useState<Member | null>(null);
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [approvalInitialTab, setApprovalInitialTab] = useState<'PENDING' | 'PASSWORDS'>('PENDING');
  const [confirmationListOpen, setConfirmationListOpen] = useState(false);
  const confirmationRootId = useMemo(() => {
    const match = window.location.pathname.match(/^\/xac-nhan\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : null;
  }, []);
  const [changeHistoryModalOpen, setChangeHistoryModalOpen] = useState(false);
  const [proposalState, setProposalState] = useState<{
    open: boolean;
    member: Member | null;
    mode: 'edit' | 'add_child' | 'add_spouse';
    husbandOnly?: boolean;
    fromConfirmation?: boolean;
    senderName?: string;
    senderRelation?: string;
    startWithAdd?: boolean;
  }>({ open: false, member: null, mode: 'edit' });
  const [directEditState, setDirectEditState] = useState<{
    open: boolean;
    member: Member | null;
    isNew: boolean;
    husbandOnly?: boolean;
  }>({ open: false, member: null, isNew: false });
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [pwaModalOpen, setPwaModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  return {
    loginModalOpen, setLoginModalOpen, backupModalOpen, setBackupModalOpen,
    confirmationProgressOpen, setConfirmationProgressOpen, lunarModalOpen, setLunarModalOpen,
    statsModalOpen, setStatsModalOpen, printModalOpen, setPrintModalOpen,
    kinshipModalOpen, setKinshipModalOpen, kinshipInitialMember, setKinshipInitialMember,
    approvalModalOpen, setApprovalModalOpen, approvalInitialTab, setApprovalInitialTab,
    confirmationListOpen, setConfirmationListOpen, confirmationRootId,
    changeHistoryModalOpen, setChangeHistoryModalOpen, proposalState, setProposalState,
    directEditState, setDirectEditState, deferredInstallPrompt, setDeferredInstallPrompt,
    pwaModalOpen, setPwaModalOpen, guideOpen, setGuideOpen,
  };
}
