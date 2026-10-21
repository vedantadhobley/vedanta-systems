import { ProjectStatus } from '@/components/project-status'
import { BtopMonitor } from '@/components/btop-monitor'

export default function VedantaSystemsRoute() {
  return (
    <>
      <ProjectStatus githubUrl="https://github.com/vedantadhobley/vedanta-systems" />
      <BtopMonitor className="mt-4" label="luv" apiPrefix="/api/btop/luv" />
      <BtopMonitor className="mt-4" label="joi" apiPrefix="/api/btop/joi" />
    </>
  )
}
