import { useLanguage } from '../app/language'
import './data-version.css'

export function DataLicenseLink() {
  const { l } = useLanguage()
  return (
    <a
      className="data-source-link"
      href={`${import.meta.env.BASE_URL}licenses/cs2opendev.txt`}
      target="_blank"
      rel="noreferrer"
    >
      {l('CS2OpenDev MIT license', 'CS2OpenDev MIT 许可证')}
    </a>
  )
}
