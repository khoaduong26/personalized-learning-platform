import Field from '../../../shared/components/ui/Field'

export default function RegistrationField(props) {
  return (
    <div className="registration-field">
      <Field required {...props} />
    </div>
  )
}
