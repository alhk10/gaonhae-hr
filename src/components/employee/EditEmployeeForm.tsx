import { loose } from "@/lib/legacyTypes";
import { isPermanentResident } from '@/utils/cpfCalculations';
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from '@/components/ui/sonner';
import { updateEmployee } from '@/services/employeeService';
import { getBranches } from '@/services/settingsService';
import { EmployeeProfile, AllowanceDeduction } from '@/types/employee';
import { Plus, Trash2 } from 'lucide-react';
import AddAllowanceDialog from './AddAllowanceDialog';
import AddDeductionDialog from './AddDeductionDialog';
import { useAuth } from '@/contexts/AuthContext';

interface EditEmployeeFormProps {
  employee: EmployeeProfile;
  onSave: (updatedEmployee: EmployeeProfile) => void;
  onCancel: () => void;
}

// Updated positions list including common casual positions
const POSITION_OPTIONS = [
  'Manager',
  'Assistant Manager',
  'Senior Executive',
  'Executive',
  'Senior Officer',
  'Officer',
  'Assistant',
  'Clerk',
  'Supervisor',
  'Team Leader',
  'Senior Specialist',
  'Specialist',
  'Analyst',
  'Senior Analyst',
  'Coordinator',
  'Administrator',
  'Receptionist',
  'Sales Executive',
  'Sales Manager',
  'Marketing Executive',
  'HR Executive',
  'HR Manager',
  'Finance Executive',
  'Finance Manager',
  'Operations Executive',
  'Operations Manager',
  'IT Support',
  'IT Manager',
  'Developer',
  'Senior Developer',
  'Project Manager',
  'Director',
  'Senior Director',
  'General Manager',
  'Senior Partner',
  'Instructor',
  'Casual Instructor',
  'Training Assistant',
  'Part-time Staff',
  'Freelancer',
  'Consultant',
  'Other'
];

const EditEmployeeForm: React.FC<EditEmployeeFormProps> = ({ employee, onSave, onCancel }) => {
  const { user, userrole } = useAuth();
  
  // Auto-convert casual employees to Daily payment type (legacy Monthly/Hourly no longer supported)
  const initialPaymentType = employee.type === 'Casual' ? 'Daily' : (employee.paymentType || 'Monthly');
  
  // Split name into first_name and last_name
  const initialFirstName = (employee as any).first_name || employee.name.split(' ')[0] || '';
  const initialLastName = (employee as any).last_name || employee.name.split(' ').slice(1).join(' ') || '';
  
  const [formData, setFormData] = useState({
    first_name: initialFirstName,
    last_name: initialLastName,
    display_name: (employee as any).display_name || employee.display_name || '',
    name: employee.name,
    nric: employee.nric,
    dateOfBirth: employee.dateOfBirth,
    residencyStatus: employee.residencyStatus,
    type: employee.type,
    baseSalary: employee.baseSalary ? employee.baseSalary.toString() : '',
    hourlyRate: employee.hourlyRate ? employee.hourlyRate.toString() : '',
    paymentType: initialPaymentType,
    bankName: employee.bankName,
    bankAccount: employee.bankAccount,
    branch: employee.branch || employee.department || '',
    position: employee.position || '',
    phone: employee.phone || '',
    address: employee.address || '',
    email: employee.email || '',
    joinDate: employee.joinDate || '',
    prStartDate: (employee as any).prStartDate || '',
    cpfContributionType: (employee as any).cpfContributionType || '',
    additionalWagesDefault: (employee as any).additionalWagesDefault != null ? String((employee as any).additionalWagesDefault) : '0',
    selfHelpGroup: (employee as any).selfHelpGroup || '',
    agencyFundAmount: (employee as any).agencyFundAmount != null ? String((employee as any).agencyFundAmount) : '',
    sdlPayable: (employee as any).sdlPayable !== false,
  });

  // Convert EmployeeAllowance[] to AllowanceDeduction[]
  const [allowances, setAllowances] = useState<AllowanceDeduction[]>(
    employee.allowances.map(a => ({ ...a, id: a.id }))
  );
  
  // Convert EmployeeDeduction[] to AllowanceDeduction[]
  const [deductions, setDeductions] = useState<AllowanceDeduction[]>(
    employee.deductions.map(d => ({ ...d, id: d.id }))
  );
  
  const [isSaving, setIsSaving] = useState(false);
  const [showAddAllowance, setShowAddAllowance] = useState(false);
  const [showAddDeduction, setShowAddDeduction] = useState(false);

  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    const loadBranches = async () => {
      try {
        const branchData = await getBranches();
        setBranches(loose(branchData));
      } catch (error) {
        console.error('Error loading branches:', error);
      }
    };
    
    loadBranches();
  }, []);

  const handleInputChange = (field: string, value: string | number | boolean) => {
    console.log(`Updating field ${field} with value:`, value);
    setFormData(prev => {
      const newData = { ...prev, [field]: value };
      // Auto-set payment type to Daily when employee type changes to Casual
      if (field === 'type' && value === 'Casual') {
        newData.paymentType = 'Daily';
      }
      // Update computed name when first_name or last_name changes
      if (field === 'first_name' || field === 'last_name') {
        const firstName = field === 'first_name' ? value : prev.first_name;
        const lastName = field === 'last_name' ? value : prev.last_name;
        newData.name = `${firstName} ${lastName}`.trim();
      }
      return newData;
    });
  };
  
  // Handle uppercase input for party fields
  const handleUppercaseInput = (field: string, value: string) => {
    handleInputChange(field, value.toUpperCase());
  };

  const handleAddAllowance = (newAllowance: AllowanceDeduction) => {
    console.log('Adding new allowance:', newAllowance);
    setAllowances(prev => [...prev, newAllowance]);
    toast("New allowance added successfully");
  };

  const handleAddDeduction = (newDeduction: AllowanceDeduction) => {
    console.log('Adding new deduction:', newDeduction);
    setDeductions(prev => [...prev, newDeduction]);
    toast("New deduction added successfully");
  };

  const handleRemoveAllowance = (id: string) => {
    setAllowances(prev => prev.filter(item => item.id !== id));
    toast("Allowance removed");
  };

  const handleRemoveDeduction = (id: string) => {
    setDeductions(prev => prev.filter(item => item.id !== id));
    toast("Deduction removed");
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      console.log('Saving employee with form data:', formData);
      
      // Validate required fields
      if (!formData.name.trim()) {
        toast("Please enter employee name");
        return;
      }
      
      if (!formData.position.trim()) {
        toast("Please select a position");
        return;
      }
      
      // Validate salary based on payment type and employee type
      if (formData.paymentType === 'Monthly' && formData.type === 'Full-Time' && !formData.baseSalary.trim()) {
        toast("Please enter base salary for monthly payment");
        return;
      }
      
      if (formData.paymentType === 'Hourly' && formData.type === 'Full-Time' && !formData.hourlyRate.trim()) {
        toast("Please enter hourly rate for hourly payment");
        return;
      }
      
      if (formData.paymentType === 'Daily' && formData.type === 'Full-Time') {
        toast("Please select Monthly or Hourly for Full-Time employees");
        return;
      }
      
      // CPF for permanent residents depends on the PR start date and, in the first two years, the contribution type.
      if (isPermanentResident(formData.residencyStatus)) {
        if (!formData.prStartDate) { toast("Please enter the PR Start Date"); return; }
        if (!formData.cpfContributionType) { toast("Please choose the CPF Contribution Type"); return; }
      }

      // Convert string values to numbers with proper null handling
      const updateData = {
        ...formData,
        baseSalary: formData.baseSalary && formData.baseSalary.trim() !== '' ? Number(formData.baseSalary) : null,
        hourlyRate: formData.hourlyRate && formData.hourlyRate.trim() !== '' ? Number(formData.hourlyRate) : null,
        prStartDate: formData.prStartDate || null,
        cpfContributionType: formData.cpfContributionType || null,
        additionalWagesDefault: formData.additionalWagesDefault && String(formData.additionalWagesDefault).trim() !== '' ? Number(formData.additionalWagesDefault) : 0,
        selfHelpGroup: formData.selfHelpGroup || null,
        agencyFundAmount: formData.agencyFundAmount && String(formData.agencyFundAmount).trim() !== '' ? Number(formData.agencyFundAmount) : null,
        sdlPayable: !!formData.sdlPayable,
      };

      console.log('Processed update data with converted numbers:', updateData);

      await updateEmployee(employee.id, updateData);
      
      const updatedEmployee: EmployeeProfile = {
        ...employee,
        ...updateData,
        baseSalary: updateData.baseSalary || undefined,
        hourlyRate: updateData.hourlyRate || undefined,
        // Convert back to EmployeeAllowance[] and EmployeeDeduction[]
        allowances: allowances.map(a => ({ ...a, id: a.id })),
        deductions: deductions.map(d => ({ ...d, id: d.id })),
      };
      
      console.log('Final updated employee object:', updatedEmployee);
      onSave(updatedEmployee);
      toast("Employee details updated successfully");
    } catch (error) {
      console.error('Error updating employee:', error);
      toast("Error updating employee details");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardContent className="p-6 space-y-4">
            <h3 className="text-lg font-semibold">Personal Information</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="first_name">First Name</Label>
                <Input
                  id="first_name"
                  value={formData.first_name}
                  onChange={(e) => handleUppercaseInput('first_name', e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="last_name">Last Name</Label>
                <Input
                  id="last_name"
                  value={formData.last_name}
                  onChange={(e) => handleUppercaseInput('last_name', e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="display_name">Display Name</Label>
              <Input
                id="display_name"
                value={formData.display_name}
                onChange={(e) => handleUppercaseInput('display_name', e.target.value)}
                placeholder={formData.name || ''}
              />
            </div>

            <div>
              <Label htmlFor="nric">NRIC/FIN</Label>
              <Input
                id="nric"
                value={formData.nric}
                onChange={(e) => handleUppercaseInput('nric', e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="dateOfBirth">Date of Birth</Label>
              <Input
                id="dateOfBirth"
                type="date"
                value={formData.dateOfBirth}
                onChange={(e) => handleInputChange('dateOfBirth', e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="residencyStatus">Residency Status</Label>
              <Select value={formData.residencyStatus} onValueChange={(value) => handleInputChange('residencyStatus', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Singapore Citizen">Singapore Citizen</SelectItem>
                  <SelectItem value="Permanent Resident Year 1">Permanent Resident Year 1</SelectItem>
                  <SelectItem value="Permanent Resident Year 2">Permanent Resident Year 2</SelectItem>
                  <SelectItem value="Work Permit">Work Permit</SelectItem>
                  <SelectItem value="S Pass">S Pass</SelectItem>
                  <SelectItem value="Employment Pass">Employment Pass</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="border-t pt-4 mt-2">
              <h4 className="text-sm font-semibold mb-3">CPF / ezpay Details</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="prStartDate">PR Start Date</Label>
                  <Input
                    id="prStartDate"
                    type="date"
                    value={formData.prStartDate}
                    onChange={(e) => handleInputChange('prStartDate', e.target.value)}
                    disabled={!isPermanentResident(formData.residencyStatus)}
                  />
                </div>
                <div>
                  <Label htmlFor="cpfContributionType">CPF Contribution Type</Label>
                  <Select
                    value={formData.cpfContributionType || 'none'}
                    onValueChange={(v) => handleInputChange('cpfContributionType', v === 'none' ? '' : v)}
                    disabled={!isPermanentResident(formData.residencyStatus)}
                  >
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">—</SelectItem>
                      <SelectItem value="F/G">F/G (Full Employer / Graduated Employee)</SelectItem>
                      <SelectItem value="G/G">G/G (Graduated / Graduated)</SelectItem>
                      <SelectItem value="F/F">F/F (Full Employer / Full Employee)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="additionalWagesDefault">Additional Wages ($)</Label>
                  <Input
                    id="additionalWagesDefault"
                    type="number"
                    step="0.01"
                    value={formData.additionalWagesDefault}
                    onChange={(e) => handleInputChange('additionalWagesDefault', e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="selfHelpGroup">Self-Help Group (Agency)</Label>
                  <Select
                    value={formData.selfHelpGroup || 'none'}
                    onValueChange={(v) => handleInputChange('selfHelpGroup', v === 'none' ? '' : v)}
                  >
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">—</SelectItem>
                      <SelectItem value="CDAC">CDAC</SelectItem>
                      <SelectItem value="MBMF">MBMF</SelectItem>
                      <SelectItem value="SINDA">SINDA</SelectItem>
                      <SelectItem value="ECF">ECF</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="agencyFundAmount">Agency Fund ($) override</Label>
                  <Input
                    id="agencyFundAmount"
                    type="number"
                    step="0.01"
                    placeholder="Auto-computed if blank"
                    value={formData.agencyFundAmount}
                    onChange={(e) => handleInputChange('agencyFundAmount', e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={!!formData.sdlPayable}
                      onChange={(e) => handleInputChange('sdlPayable', e.target.checked as any)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    SDL Payable
                  </label>
                </div>
              </div>
            </div>

            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => handleInputChange('phone', e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                value={formData.address}
                onChange={(e) => handleUppercaseInput('address', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-4">
            <h3 className="text-lg font-semibold">Work Information</h3>
            
            <div>
              <Label htmlFor="branch">Branch</Label>
              <Select value={formData.branch} onValueChange={(value) => handleInputChange('branch', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a branch" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.name}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="position">Position</Label>
              <Select value={formData.position} onValueChange={(value) => handleInputChange('position', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a position" />
                </SelectTrigger>
                <SelectContent>
                  {POSITION_OPTIONS.map((position) => (
                    <SelectItem key={position} value={position}>
                      {position}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="type">Employment Type</Label>
              <Select value={formData.type} onValueChange={(value) => handleInputChange('type', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Full-Time">Full-Time</SelectItem>
                  <SelectItem value="Casual">Casual</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Superadmin can edit join date */}
            {userrole === 'superadmin' && (
              <div className="bg-blue-50 p-4 rounded-lg border-l-4 border-blue-500">
                <Label htmlFor="joinDate" className="text-blue-800 font-medium">Join Date</Label>
                <Input
                  id="joinDate"
                  type="date"
                  value={formData.joinDate}
                  onChange={(e) => handleInputChange('joinDate', e.target.value)}
                  className="mt-1 border-blue-300 focus:border-blue-500"
                />
                <p className="text-xs text-blue-600 mt-2 font-medium">
                  ⚠️ Join date affects leave entitlement calculations and pro-rating
                </p>
              </div>
            )}

            <div>
              <Label htmlFor="paymentType">Payment Type</Label>
              {formData.type === 'Full-Time' ? (
                <Select value={formData.paymentType} onValueChange={(value) => handleInputChange('paymentType', value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Monthly">Monthly</SelectItem>
                    <SelectItem value="Hourly">Hourly</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <div className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm">
                  Dynamic Pricing
                </div>
              )}
              {formData.type === 'Casual' && (
                <p className="text-xs text-muted-foreground mt-1">
                  Pay calculated from slot bookings and qualifications
                </p>
              )}
            </div>

            {/* Show Base Salary for Monthly payment (Full-Time only) */}
            {formData.paymentType === 'Monthly' && formData.type === 'Full-Time' && (
              <div>
                <Label htmlFor="baseSalary">Base Salary (S$)</Label>
                <Input
                  id="baseSalary"
                  type="number"
                  step="0.01"
                  value={formData.baseSalary}
                  onChange={(e) => {
                    console.log('Base salary input changed to:', e.target.value);
                    handleInputChange('baseSalary', e.target.value);
                  }}
                  placeholder="Enter base salary"
                />
              </div>
            )}

            {formData.paymentType === 'Hourly' && formData.type === 'Full-Time' && (
              <div>
                <Label htmlFor="hourlyRate">Hourly Rate (S$)</Label>
                <Input
                  id="hourlyRate"
                  type="number"
                  step="0.01"
                  value={formData.hourlyRate}
                  onChange={(e) => handleInputChange('hourlyRate', e.target.value)}
                  placeholder="Enter hourly rate"
                />
              </div>
            )}

            <div>
              <Label htmlFor="bankName">Bank Name</Label>
              <Input
                id="bankName"
                value={formData.bankName}
                onChange={(e) => handleUppercaseInput('bankName', e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="bankAccount">Bank Account</Label>
              <Input
                id="bankAccount"
                value={formData.bankAccount}
                onChange={(e) => handleUppercaseInput('bankAccount', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Allowances</h3>
              <Button size="sm" onClick={() => setShowAddAllowance(true)}>
                <Plus className="w-4 h-4 mr-1" />
                Add
              </Button>
            </div>
            <div className="space-y-2">
              {allowances.map((allowance) => (
                <div key={allowance.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex-1">
                    <div className="font-medium">{allowance.name}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleRemoveAllowance(allowance.id)}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))}
              {allowances.length === 0 && (
                <div className="text-center text-gray-500 py-4">
                  No allowances configured
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Deductions</h3>
              <Button size="sm" onClick={() => setShowAddDeduction(true)}>
                <Plus className="w-4 h-4 mr-1" />
                Add
              </Button>
            </div>
            <div className="space-y-2">
              {deductions.map((deduction) => (
                <div key={deduction.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex-1">
                    <div className="font-medium">{deduction.name}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleRemoveDeduction(deduction.id)}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))}
              {deductions.length === 0 && (
                <div className="text-center text-gray-500 py-4">
                  No deductions configured
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end space-x-4">
        <Button variant="outline" onClick={onCancel} disabled={isSaving}>
          Cancel
        </Button>
        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? 'Saving...' : 'Save Changes'}
        </Button>
      </div>

      <AddAllowanceDialog
        open={showAddAllowance}
        onOpenChange={setShowAddAllowance}
        onAdd={handleAddAllowance}
      />

      <AddDeductionDialog
        open={showAddDeduction}
        onOpenChange={setShowAddDeduction}
        onAdd={handleAddDeduction}
      />
    </div>
  );
};

export default EditEmployeeForm;
