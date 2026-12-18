import React from 'react'
import { NavigationSection } from '../../store/projectStore'
import { Users, MapPin, Lightbulb, FileText, Globe, Compass, Clock, LayoutGrid, Target } from 'lucide-react'

interface PlaceholderViewProps {
  section: NavigationSection
}

const SECTION_DETAILS: Record<
  NavigationSection,
  { title: string; subtitle: string; icon: React.ReactNode; phase: string }
> = {
  manuscript: {
    title: 'Manuscript',
    subtitle: 'Your story chapters and scenes.',
    icon: <FileText size={32} />,
    phase: 'Phase 1'
  },
  storyboard: {
    title: 'Storyboard',
    subtitle: 'Visual scene cards and corkboard planning.',
    icon: <LayoutGrid size={32} />,
    phase: 'Phase 3'
  },
  characters: {
    title: 'Characters Database',
    subtitle: 'Cast profiles, arcs, relationships, and dialogue voices.',
    icon: <Users size={32} />,
    phase: 'Phase 3'
  },
  relationships: {
    title: 'Relationship Graph',
    subtitle: 'Interactive character connections and relationship network.',
    icon: <Users size={32} />,
    phase: 'Phase 3'
  },
  locations: {
    title: 'Locations & Settings',
    subtitle: 'Atmospheric world settings, sensory details, and geography.',
    icon: <MapPin size={32} />,
    phase: 'Phase 3'
  },
  ideas: {
    title: 'Ideas & Brainstorming',
    subtitle: 'Story seeds, snippets, plot twists, and fleeting thoughts.',
    icon: <Lightbulb size={32} />,
    phase: 'Phase 4'
  },
  notes: {
    title: 'Author Notes',
    subtitle: 'Scratchpad and planning notes for revision and pacing.',
    icon: <FileText size={32} />,
    phase: 'Phase 4'
  },
  world: {
    title: 'World Bible',
    subtitle: 'Lore, magic systems, technology, cultures, and factions.',
    icon: <Globe size={32} />,
    phase: 'Phase 3'
  },
  research: {
    title: 'Research & References',
    subtitle: 'Historical documents, links, photos, and subject matter research.',
    icon: <Compass size={32} />,
    phase: 'Phase 4'
  },
  timeline: {
    title: 'Story Timeline',
    subtitle: 'Chronological event tracking and character whereabouts.',
    icon: <Clock size={32} />,
    phase: 'Phase 5'
  },
  snapshots: {
    title: 'Version History',
    subtitle: 'Immutable manuscript snapshots and project history.',
    icon: <Clock size={32} />,
    phase: 'Phase 3'
  },
  export: {
    title: 'Export & Compile',
    subtitle: 'Generate professional EPUB, DOCX, and PDF manuscripts.',
    icon: <FileText size={32} />,
    phase: 'Phase 4'
  },
  names: {
    title: 'Name Generator',
    subtitle: 'Generate authentic character and location names.',
    icon: <Users size={32} />,
    phase: 'Phase 4'
  },
  chekhov: {
    title: "Chekhov's Guns & Clues",
    subtitle: "Track planted foreshadowing, promises, secrets, and payoff scenes.",
    icon: <Target size={32} />,
    phase: "Phase 3"
  },
  wheels: {
    title: 'Wheels',
    subtitle: 'Character name and surname generator.',
    icon: <Compass size={32} />,
    phase: 'Tools'
  },
  cards: {
    title: 'Cards',
    subtitle: 'Notes, ideas, places, clues and to-dos in one place.',
    icon: <Compass size={32} />,
    phase: 'Story'
  },
  insights: {
    title: 'Writing hub',
    subtitle: 'Goals, statistics and checks.',
    icon: <Compass size={32} />,
    phase: 'Tools'
  }
}

export const PlaceholderView: React.FC<PlaceholderViewProps> = ({ section }) => {
  const details = SECTION_DETAILS[section] || SECTION_DETAILS.manuscript

  return (
    <div
      style={{
        flex: 1,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px',
        textAlign: 'center',
        backgroundColor: 'var(--bg-canvas)'
      }}
    >
      <div
        style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--accent)',
          marginBottom: '16px'
        }}
      >
        {details.icon}
      </div>

      <h2
        style={{
          fontSize: '20px',
          fontWeight: 700,
          color: 'var(--text-main)',
          marginBottom: '8px'
        }}
      >
        {details.title}
      </h2>

      <p
        style={{
          fontSize: '14px',
          color: 'var(--text-muted)',
          maxWidth: '420px',
          lineHeight: 1.6,
          marginBottom: '16px'
        }}
      >
        {details.subtitle}
      </p>

      <span
        style={{
          display: 'inline-block',
          padding: '4px 10px',
          borderRadius: '4px',
          backgroundColor: 'var(--status-draft-bg)',
          color: 'var(--status-draft-text)',
          fontSize: '12px',
          fontWeight: 600,
          letterSpacing: '0.04em'
        }}
      >
        Scheduled for {details.phase}
      </span>
    </div>
  )
}
