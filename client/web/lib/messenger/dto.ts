/**
 * The messenger's DTOs, from the contract package (@mantle/client-types:
 * dto/messenger, dto/people, dto/calls). One name is the client's own:
 * MessengerCallEvent, the call lines of a message's event.
 */
import type { MessengerEvent } from '@mantle/client-types/dto/messenger';

export type {
  MessengerAttachment,
  MessengerAttachmentResponse,
  MessengerAuthorKind,
  MessengerAvatar,
  MessengerConversation,
  MessengerConversationKind,
  MessengerCreateRequest,
  MessengerCreateResponse,
  MessengerDeskKind,
  MessengerDeskStatus,
  MessengerDirectoryEntry,
  MessengerDirectoryResponse,
  MessengerEvent,
  MessengerFavouriteKind,
  MessengerListResponse,
  MessengerListRow,
  MessengerMention,
  MessengerMessage,
  MessengerMessagesResponse,
  MessengerMessageStatus,
  MessengerOpenToResponse,
  MessengerParticipant,
  MessengerParticipantKind,
  MessengerPatchRequest,
  MessengerPreview,
  MessengerReaction,
  MessengerRowKind,
  MessengerSendRequest,
  MessengerSendResponse,
  MessengerStreamEvent,
  MessengerUnreadResponse,
} from '@mantle/client-types/dto/messenger';
export type { PersonCard } from '@mantle/client-types/dto/people';
export type {
  MessengerCall,
  MessengerCallEndedReason,
  MessengerCallIce,
  MessengerCallJoinResponse,
  MessengerCallParticipant,
  MessengerCallsResponse,
  MessengerCallStartRequest,
  MessengerCapabilities,
} from '@mantle/client-types/dto/calls';

/** The most characters of a description, after trimming (the server
 *  refuses more). */
export { PERSON_DESCRIPTION_MAX } from '@mantle/client-types/person-description';

/** The call lines of a message's event. */
export type MessengerCallEvent = Extract<
  MessengerEvent,
  { type: 'call_started' | 'call_ended' | 'call_cap' }
>;
