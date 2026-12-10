import { IsString, Matches, MaxLength } from 'class-validator';

/** URL में session id: सिर्फ सुरक्षित अक्षर (Rule 09)। */
export class SessionIdParams {
  @IsString()
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9_-]+$/)
  id: string;
}
