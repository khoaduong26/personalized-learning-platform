export default function Icon({ name, className = 'h-5 w-5' }) {
  const filename = name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase())
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <use href={`${import.meta.env.BASE_URL}icons/${filename}.svg#icon`} />
    </svg>
  )
}
