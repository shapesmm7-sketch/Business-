import {
  BusinessOrder,
  Customer,
  GuestRoomAssignment,
  GuestVisit,
  GuestVisitStatus,
  HospitalityVenueType,
} from '../types';
import { StorageService } from '../services/storage';

export function isHotelBusinessContext(venueType?: HospitalityVenueType): boolean {
  if (venueType === 'hotel' || venueType === 'lodge') return true;
  try {
    return StorageService.getProfile()?.businessType === 'hotels-restaurant';
  } catch {
    return false;
  }
}

function normalizePhoneTail(phone?: string): string {
  return String(phone || '').replace(/\D/g, '').slice(-9);
}

function findMatchingCustomer(
  customers: Customer[],
  customerId?: string,
  name?: string,
  phone?: string,
  deterministicId?: string
): Customer | undefined {
  if (deterministicId) {
    const byDet = customers.find((c) => c.id === deterministicId);
    if (byDet) return byDet;
  }
  if (customerId) {
    const byId = customers.find((c) => c.id === customerId);
    if (byId) return byId;
  }
  const tail = normalizePhoneTail(phone);
  if (tail.length >= 7) {
    const byPhone = customers.find((c) => normalizePhoneTail(c.contact) === tail);
    if (byPhone) return byPhone;
  }
  const cleanName = String(name || '').trim().toLowerCase();
  if (cleanName && cleanName !== 'walk-in guest') {
    const byName = customers.find((c) => c.name.trim().toLowerCase() === cleanName);
    if (byName) return byName;
  }
  return undefined;
}

function mapRoomOrderStatusToGuestStatus(order: BusinessOrder): GuestVisitStatus {
  const st = order.status;
  const rmSt = order.roomStatus;
  if (st === 'Checked In' || (rmSt === 'Checked In' && !['Checked Out', 'Cancelled', 'No Show', 'Completed'].includes(st))) {
    return 'Checked In';
  }
  if (st === 'Checked Out' || rmSt === 'Checked Out' || st === 'Completed') {
    return 'Checked Out';
  }
  if (st === 'Cancelled' || rmSt === 'Cancelled') {
    return 'Cancelled';
  }
  if (st === 'No Show' || rmSt === 'No Show') {
    return 'No Show';
  }
  return 'Expected';
}

function mapMenuOrderStatusToGuestStatus(order: BusinessOrder): GuestVisitStatus {
  const st = order.status;
  if (st === 'Checked In') return 'Checked In';
  if (st === 'Checked Out' || st === 'Completed') return 'Checked Out';
  if (st === 'Cancelled') return 'Cancelled';
  if (st === 'No Show') return 'No Show';
  if (st === 'Reserved') return 'Expected';
  if (
    order.orderType === 'dine_in' ||
    order.orderType === 'room_service' ||
    order.orderType === 'bar_counter' ||
    Boolean(order.tableNumber || order.roomNumber)
  ) {
    return 'Checked In';
  }
  return 'Expected';
}

function mapVisitStatusToRoomAssignStatus(
  status: GuestVisitStatus
): GuestRoomAssignment['status'] {
  if (status === 'Checked In') return 'Occupied';
  if (status === 'Checked Out') return 'Released';
  if (status === 'Cancelled' || status === 'No Show') return 'Cancelled';
  return 'Reserved';
}

export function syncHotelOrdersToGuests(ordersToSync: BusinessOrder[]): { changed: boolean } {
  if (!Array.isArray(ordersToSync) || ordersToSync.length === 0) {
    return { changed: false };
  }

  let changed = false;
  const nowIso = new Date().toISOString();
  const customers = StorageService.getCustomers();
  const visits = StorageService.getGuestVisits();
  const assignments = StorageService.getGuestRoomAssignments();
  const rooms = StorageService.getBusinessRooms();

  for (const order of ordersToSync) {
    if (!order || !order.id) continue;
    if (!isHotelBusinessContext(order.venueType)) continue;

    const isRoomOrder =
      order.orderKind === 'room' ||
      order.orderType === 'room_booking' ||
      Boolean(order.roomBooking);

    const rawName = String(order.customerName || '').trim();
    const cleanName = rawName.toLowerCase() === 'walk-in guest' ? '' : rawName;
    const cleanPhone = String(order.customerPhone || '').trim();
    const rawRoom = String(order.roomBooking?.roomNumber || order.roomNumber || '').trim();
    const cleanRoomNum = rawRoom.replace(/^room\s+/i, '').trim();

    const existingOrderVisit = visits.find(
      (v) =>
        v.sourceOrderId === order.id ||
        v.id === `visit-ord-${order.id}` ||
        (order.orderNumber && v.reservationNumber === order.orderNumber)
    );

    if (!isRoomOrder) {
      // Sync guest entries from non-room hotel orders when guest name and phone are added
      // (or when a linked customer/visit already exists with contact details).
      let matchedExistingCust =
        order.customerId ? customers.find((c) => c.id === order.customerId) : undefined;
      if (!matchedExistingCust && (cleanName || cleanPhone)) {
        matchedExistingCust = findMatchingCustomer(
          customers,
          order.customerId,
          cleanName,
          cleanPhone,
          `cust-ord-${order.id}`
        );
      }
      const effectivePhone = cleanPhone || String(matchedExistingCust?.contact || '').trim();
      const effectiveName = cleanName || String(matchedExistingCust?.name || '').trim();
      const hasNameAndPhone = Boolean(effectiveName && effectivePhone);
      if (!hasNameAndPhone && !existingOrderVisit) {
        continue;
      }

      let customer =
        matchedExistingCust ||
        findMatchingCustomer(
          customers,
          order.customerId,
          effectiveName,
          effectivePhone,
          `cust-ord-${order.id}`
        );
      if (!customer) {
        const displayName = effectiveName || effectivePhone;
        if (!displayName) continue;
        customer = StorageService.addCustomer({
          name: displayName,
          contact: effectivePhone,
        });
        customers.unshift(customer);
        changed = true;
      } else if (effectivePhone && !String(customer.contact || '').trim()) {
        StorageService.updateCustomer(customer.id, { contact: effectivePhone });
        customer = { ...customer, contact: effectivePhone };
        const idx = customers.findIndex((c) => c.id === customer!.id);
        if (idx >= 0) customers[idx] = customer;
        changed = true;
      }

      // Check if this guest already has an active stay (e.g., from a room booking or Guests page check-in)
      const hasOtherActiveStay = visits.some(
        (v) =>
          v.guestId === customer!.id &&
          v.id !== existingOrderVisit?.id &&
          (v.status === 'Checked In' || v.status === 'Expected')
      );
      if (hasOtherActiveStay && !existingOrderVisit) {
        continue;
      }

      const mappedStatus = mapMenuOrderStatusToGuestStatus(order);
      const visitId = existingOrderVisit?.id || `visit-ord-${order.id}`;
      const nextVisit: GuestVisit = {
        id: visitId,
        guestId: customer.id,
        guestNameSnapshot: cleanName || existingOrderVisit?.guestNameSnapshot || customer.name,
        guestPhoneSnapshot: cleanPhone || existingOrderVisit?.guestPhoneSnapshot || customer.contact || '',
        reservationNumber: order.orderNumber || existingOrderVisit?.reservationNumber || '',
        venueType: order.venueType || 'hotel',
        isGroupBooking: existingOrderVisit?.isGroupBooking || false,
        adultsCount: existingOrderVisit?.adultsCount || 1,
        childrenCount: existingOrderVisit?.childrenCount || 0,
        accompanyingCount: existingOrderVisit?.accompanyingCount || 0,
        visitType:
          existingOrderVisit?.visitType ||
          (order.orderType === 'room_service'
            ? 'Room Service'
            : order.orderType === 'dine_in'
            ? 'Walk-in'
            : 'Order'),
        arrivalDate: existingOrderVisit?.arrivalDate || (order.createdAt || nowIso).slice(0, 10),
        expectedDepartureDate: existingOrderVisit?.expectedDepartureDate,
        expectedCheckOutAt: existingOrderVisit?.expectedCheckOutAt,
        actualCheckInAt:
          mappedStatus === 'Checked In' || mappedStatus === 'Checked Out'
            ? existingOrderVisit?.actualCheckInAt || order.createdAt || nowIso
            : existingOrderVisit?.actualCheckInAt,
        actualCheckOutAt:
          mappedStatus === 'Checked Out'
            ? existingOrderVisit?.actualCheckOutAt || order.completedAt || order.updatedAt || nowIso
            : existingOrderVisit?.actualCheckOutAt,
        status: mappedStatus,
        tablePreference: order.tableNumber || existingOrderVisit?.tablePreference,
        specialNotes: order.notes || existingOrderVisit?.specialNotes,
        checkedInByWorkerId:
          existingOrderVisit?.checkedInByWorkerId || order.createdByWorkerId || order.staffId,
        checkedInByName:
          existingOrderVisit?.checkedInByName || order.createdByWorkerName || order.staffName,
        checkedOutByWorkerId:
          mappedStatus === 'Checked Out'
            ? existingOrderVisit?.checkedOutByWorkerId || order.paymentVerifiedById
            : existingOrderVisit?.checkedOutByWorkerId,
        checkedOutByName:
          mappedStatus === 'Checked Out'
            ? existingOrderVisit?.checkedOutByName || order.paymentVerifiedByName
            : existingOrderVisit?.checkedOutByName,
        createdByWorkerId:
          existingOrderVisit?.createdByWorkerId || order.createdByWorkerId || order.staffId,
        createdByName:
          existingOrderVisit?.createdByName || order.createdByWorkerName || order.staffName,
        sourceOrderId: order.id,
        createdAt: existingOrderVisit?.createdAt || order.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const visitChanged =
        !existingOrderVisit ||
        existingOrderVisit.status !== nextVisit.status ||
        existingOrderVisit.guestId !== nextVisit.guestId ||
        existingOrderVisit.guestNameSnapshot !== nextVisit.guestNameSnapshot ||
        existingOrderVisit.guestPhoneSnapshot !== nextVisit.guestPhoneSnapshot ||
        existingOrderVisit.sourceOrderId !== nextVisit.sourceOrderId;

      if (visitChanged) {
        StorageService.saveGuestVisit(nextVisit);
        const vIdx = visits.findIndex((v) => v.id === nextVisit.id);
        if (vIdx >= 0) visits[vIdx] = nextVisit;
        else visits.unshift(nextVisit);
        changed = true;
      }
      continue;
    }

    // Room Order -> Guests sync (Reserved / Expected, Checked In, Checked Out, Cancelled, No Show)
    if (!cleanName && !cleanPhone && !cleanRoomNum && !existingOrderVisit) {
      continue;
    }

    const mappedStatus = mapRoomOrderStatusToGuestStatus(order);
    const detCustId = !cleanName && !cleanPhone ? `cust-ord-${order.id}` : undefined;
    let customer = findMatchingCustomer(
      customers,
      order.customerId,
      cleanName,
      cleanPhone,
      detCustId
    );
    if (!customer) {
      const displayName =
        cleanName || cleanPhone || (cleanRoomNum ? `Room ${cleanRoomNum} Guest` : 'Hotel Guest');
      customer = StorageService.addCustomer({
        name: displayName,
        contact: cleanPhone,
      });
      customers.unshift(customer);
      changed = true;
    } else if (cleanPhone && !String(customer.contact || '').trim()) {
      StorageService.updateCustomer(customer.id, { contact: cleanPhone });
      customer = { ...customer, contact: cleanPhone };
      const idx = customers.findIndex((c) => c.id === customer!.id);
      if (idx >= 0) customers[idx] = customer;
      changed = true;
    }

    const expectedOutIso = order.roomBooking?.expectedCheckoutAt || existingOrderVisit?.expectedCheckOutAt;
    const expectedDepDate = expectedOutIso
      ? expectedOutIso.slice(0, 10)
      : existingOrderVisit?.expectedDepartureDate;
    const arrivalDate = (
      order.roomBooking?.actualCheckInAt ||
      order.roomBooking?.checkInAt ||
      order.createdAt ||
      nowIso
    ).slice(0, 10);

    const visitId = existingOrderVisit?.id || `visit-ord-${order.id}`;
    const nextVisit: GuestVisit = {
      id: visitId,
      guestId: customer.id,
      guestNameSnapshot: cleanName || existingOrderVisit?.guestNameSnapshot || customer.name,
      guestPhoneSnapshot: cleanPhone || existingOrderVisit?.guestPhoneSnapshot || customer.contact || '',
      reservationNumber: order.orderNumber || existingOrderVisit?.reservationNumber || '',
      venueType: order.venueType || 'hotel',
      isGroupBooking: existingOrderVisit?.isGroupBooking || false,
      adultsCount:
        existingOrderVisit?.adultsCount || Math.max(1, Number(order.roomBooking?.guestsCount) || 1),
      childrenCount: existingOrderVisit?.childrenCount || 0,
      accompanyingCount: existingOrderVisit?.accompanyingCount || 0,
      visitType: existingOrderVisit?.visitType || 'Reservation',
      arrivalDate,
      expectedDepartureDate: expectedDepDate,
      expectedCheckOutAt: expectedOutIso,
      actualCheckInAt:
        mappedStatus === 'Checked In' || mappedStatus === 'Checked Out'
          ? order.roomBooking?.actualCheckInAt || existingOrderVisit?.actualCheckInAt || order.updatedAt || nowIso
          : existingOrderVisit?.actualCheckInAt,
      actualCheckOutAt:
        mappedStatus === 'Checked Out'
          ? order.roomBooking?.actualCheckoutAt || existingOrderVisit?.actualCheckOutAt || order.updatedAt || nowIso
          : existingOrderVisit?.actualCheckOutAt,
      status: mappedStatus,
      specialNotes: order.notes || existingOrderVisit?.specialNotes,
      checkedInByWorkerId:
        mappedStatus === 'Checked In' || mappedStatus === 'Checked Out'
          ? existingOrderVisit?.checkedInByWorkerId || order.createdByWorkerId || order.staffId
          : existingOrderVisit?.checkedInByWorkerId,
      checkedInByName:
        mappedStatus === 'Checked In' || mappedStatus === 'Checked Out'
          ? existingOrderVisit?.checkedInByName || order.createdByWorkerName || order.staffName
          : existingOrderVisit?.checkedInByName,
      checkedOutByWorkerId:
        mappedStatus === 'Checked Out'
          ? existingOrderVisit?.checkedOutByWorkerId || order.staffId
          : existingOrderVisit?.checkedOutByWorkerId,
      checkedOutByName:
        mappedStatus === 'Checked Out'
          ? existingOrderVisit?.checkedOutByName || order.staffName
          : existingOrderVisit?.checkedOutByName,
      createdByWorkerId:
        existingOrderVisit?.createdByWorkerId || order.createdByWorkerId || order.staffId,
      createdByName:
        existingOrderVisit?.createdByName || order.createdByWorkerName || order.staffName,
      sourceOrderId: order.id,
      createdAt: existingOrderVisit?.createdAt || order.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const visitChanged =
      !existingOrderVisit ||
      existingOrderVisit.status !== nextVisit.status ||
      existingOrderVisit.guestId !== nextVisit.guestId ||
      existingOrderVisit.guestNameSnapshot !== nextVisit.guestNameSnapshot ||
      existingOrderVisit.guestPhoneSnapshot !== nextVisit.guestPhoneSnapshot ||
      existingOrderVisit.expectedDepartureDate !== nextVisit.expectedDepartureDate ||
      existingOrderVisit.expectedCheckOutAt !== nextVisit.expectedCheckOutAt ||
      existingOrderVisit.actualCheckInAt !== nextVisit.actualCheckInAt ||
      existingOrderVisit.actualCheckOutAt !== nextVisit.actualCheckOutAt ||
      existingOrderVisit.sourceOrderId !== nextVisit.sourceOrderId;

    if (visitChanged) {
      StorageService.saveGuestVisit(nextVisit);
      const vIdx = visits.findIndex((v) => v.id === nextVisit.id);
      if (vIdx >= 0) visits[vIdx] = nextVisit;
      else visits.unshift(nextVisit);
      changed = true;
    }

    if (cleanRoomNum) {
      const matchedRoom = rooms.find(
        (r) =>
          (order.roomBooking?.roomId && r.id === order.roomBooking.roomId) ||
          r.roomNumber.trim().toLowerCase() === cleanRoomNum.toLowerCase()
      );
      const existingAssign = assignments.find(
        (a) => a.visitId === visitId || a.id === `groom-ord-${order.id}`
      );
      const nextAssignStatus = mapVisitStatusToRoomAssignStatus(mappedStatus);
      const nextAssign: GuestRoomAssignment = {
        id: existingAssign?.id || `groom-ord-${order.id}`,
        visitId,
        guestId: customer.id,
        roomNumber: cleanRoomNum,
        roomType:
          order.roomBooking?.roomType || matchedRoom?.roomType || existingAssign?.roomType || 'Standard',
        assignedRoom: cleanRoomNum,
        roomsBooked: existingAssign?.roomsBooked || 1,
        occupantsCount:
          existingAssign?.occupantsCount || Math.max(1, Number(order.roomBooking?.guestsCount) || 1),
        bedPreference: existingAssign?.bedPreference,
        bedPreferenceRequired: existingAssign?.bedPreferenceRequired || 'optional',
        checkInDate: arrivalDate,
        expectedCheckoutDate: expectedDepDate,
        status: nextAssignStatus,
        assignedByWorkerId:
          existingAssign?.assignedByWorkerId || order.createdByWorkerId || order.staffId,
        assignedByName:
          existingAssign?.assignedByName || order.createdByWorkerName || order.staffName,
        createdAt: existingAssign?.createdAt || order.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const assignChanged =
        !existingAssign ||
        existingAssign.status !== nextAssign.status ||
        existingAssign.roomNumber !== nextAssign.roomNumber ||
        existingAssign.expectedCheckoutDate !== nextAssign.expectedCheckoutDate ||
        existingAssign.guestId !== nextAssign.guestId;

      if (assignChanged) {
        StorageService.saveGuestRoomAssignment(nextAssign);
        const aIdx = assignments.findIndex((a) => a.id === nextAssign.id);
        if (aIdx >= 0) assignments[aIdx] = nextAssign;
        else assignments.unshift(nextAssign);
        changed = true;
      }
    }
  }

  return { changed };
}

export function syncHotelOrderToGuests(order: BusinessOrder): { changed: boolean } {
  return syncHotelOrdersToGuests([order]);
}
